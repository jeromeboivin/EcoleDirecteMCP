import { afterEach, describe, expect, it, vi } from "vitest";
import { EdDataService } from "../../src/ecoledirecte/data/service.js";
import type { AuthState } from "../../src/ecoledirecte/auth/types.js";
import type { EdHttpClient } from "../../src/ecoledirecte/http/client.js";
import { ApiCode, type RawApiResponse } from "../../src/ecoledirecte/api/normalize.js";

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

function jsonResponse(body: RawApiResponse): Response {
  return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
}

function makeHttp(body: RawApiResponse): EdHttpClient {
  return {
    version: "4.96.3",
    postForm: vi.fn().mockImplementation(() => Promise.resolve(jsonResponse(body))),
    get: vi.fn(),
    captureAuthHeaders: vi.fn(),
  } as unknown as EdHttpClient;
}

function makeAuth(state: AuthState) {
  return {
    getState: vi.fn().mockReturnValue(state),
    validateSession: vi.fn().mockResolvedValue(state),
    switchAccount: vi.fn().mockResolvedValue(state),
  };
}

const familyState: AuthState = {
  status: "authenticated",
  token: "tok",
  accounts: [{
    id: 828,
    idLogin: 1,
    type: "1",
    name: "Anne Roudier-Boivin",
    main: true,
    current: true,
    students: [{ id: 1154, name: "Antonin Boivin", classId: 18, className: "3B", classCode: "3B" }],
  }],
};

const teacherState: AuthState = {
  status: "authenticated",
  token: "tok",
  accounts: [{
    id: 221,
    idLogin: 2,
    type: "P",
    name: "Mme D. PROF",
    main: true,
    current: true,
    classes: [{ id: 85, code: "1C", label: "Premiere C" }],
  }],
};

const profileBody: RawApiResponse = {
  code: ApiCode.OK,
  token: "",
  message: "",
  data: {
    id: 1154,
    nom: "BOIVIN",
    prenom: "Antonin",
    photo: "//doc1.ecoledirecte.com/PhotoEleves/0381733C_abc/def.jpg",
    classeId: 18,
    classeLibelle: "3B",
  },
};

const rosterBody: RawApiResponse = {
  code: ApiCode.OK,
  token: "",
  message: "",
  data: {
    eleves: [
      { id: 6099, prenom: "Irem", nom: "AKYOL", photo: "//doc1.ecoledirecte.com/PhotoEleves/0381733C_x/y.jpg" },
      { id: 6100, prenom: "Paul", nom: "SANSPHOTO" },
      { id: 6101, prenom: "Eve", nom: "AILLEURS", photo: "https://evil.example/e.jpg" },
    ],
    entity: { id: 85, code: "1C", libelle: "Premiere C", type: "C" },
  },
};

function stubPhotoFetch(response: Response) {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("downloadStudentPhoto", () => {
  it("downloads a family student's photo without sending session credentials", async () => {
    const fetchMock = stubPhotoFetch(new Response(JPEG, { headers: { "content-type": "image/jpeg" } }));
    const service = new EdDataService(makeHttp(profileBody), makeAuth(familyState) as any);

    const result = await service.downloadStudentPhoto({ studentId: 1154 });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.scope).toBe("student");
      expect(result.data.student).toEqual({ id: 1154, name: "Antonin BOIVIN" });
      expect(result.data.mimeType).toBe("image/jpeg");
      expect(result.data.contentLength).toBe(JPEG.length);
      expect(result.data.contentBase64).toBe(Buffer.from(JPEG).toString("base64"));
      expect(result.data.photoUrl).toBe("https://doc1.ecoledirecte.com/PhotoEleves/0381733C_abc/def.jpg");
    }
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://doc1.ecoledirecte.com/PhotoEleves/0381733C_abc/def.jpg");
    expect(init.headers.Referer).toBe("https://www.ecoledirecte.com/");
    expect(init.headers).not.toHaveProperty("Cookie");
    expect(init.headers).not.toHaveProperty("X-Token");
  });

  it("reads the photo from a class roster for teacher accounts", async () => {
    stubPhotoFetch(new Response(JPEG, { headers: { "content-type": "image/jpeg; charset=binary" } }));
    const service = new EdDataService(makeHttp(rosterBody), makeAuth(teacherState) as any);

    const result = await service.downloadStudentPhoto({ classId: 85, studentId: 6099 });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.scope).toBe("class");
      expect(result.data.student).toEqual({ id: 6099, name: "Irem AKYOL" });
      expect(result.data.class).toMatchObject({ id: 85 });
      expect(result.data.mimeType).toBe("image/jpeg");
    }
  });

  it("requires studentId with classId and a student that is in the roster", async () => {
    const fetchMock = stubPhotoFetch(new Response(JPEG, { headers: { "content-type": "image/jpeg" } }));
    const service = new EdDataService(makeHttp(rosterBody), makeAuth(teacherState) as any);

    const missing = await service.downloadStudentPhoto({ classId: 85 });
    expect(missing.ok).toBe(false);

    const unknown = await service.downloadStudentPhoto({ classId: 85, studentId: 999 });
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.error).toContain("not in class 85");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails cleanly when the student has no photo or a non-EcoleDirecte photo URL", async () => {
    const fetchMock = stubPhotoFetch(new Response(JPEG, { headers: { "content-type": "image/jpeg" } }));
    const service = new EdDataService(makeHttp(rosterBody), makeAuth(teacherState) as any);

    const none = await service.downloadStudentPhoto({ classId: 85, studentId: 6100 });
    expect(none.ok).toBe(false);
    if (!none.ok) expect(none.error).toContain("No photo is available");

    const foreign = await service.downloadStudentPhoto({ classId: 85, studentId: 6101 });
    expect(foreign.ok).toBe(false);
    if (!foreign.ok) expect(foreign.error).toContain("not an https EcoleDirecte address");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports HTTP errors and non-image responses", async () => {
    const service = new EdDataService(makeHttp(profileBody), makeAuth(familyState) as any);

    stubPhotoFetch(new Response("nope", { status: 404 }));
    const notFound = await service.downloadStudentPhoto({ studentId: 1154 });
    expect(notFound.ok).toBe(false);
    if (!notFound.ok) expect(notFound.error).toContain("HTTP 404");

    stubPhotoFetch(new Response("<html></html>", { headers: { "content-type": "text/html" } }));
    const html = await service.downloadStudentPhoto({ studentId: 1154 });
    expect(html.ok).toBe(false);
    if (!html.ok) expect(html.error).toContain("instead of an image");
  });
});
