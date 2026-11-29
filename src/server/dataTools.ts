import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type {
  ClassVieDeLaClasseResult,
  DataFailure,
  DataResult,
  EdDataService,
  FamilyDocumentDownloadResult,
  FamilyDocumentsResult,
  FamilyInvoicesResult,
  FamilyMessageDetailResult,
  FamilyMessagesResult,
  StudentCahierDeTextesAttachmentResult,
  StudentCahierDeTextesResult,
  StudentCahierDeTextesDayResult,
  StudentCarnetCorrespondanceResult,
  StudentEmploiDuTempsResult,
  StudentMessagesResult,
  StudentNotesResult,
  StudentProfileResult,
  StudentSessionsRdvResult,
  StudentVieScolaireResult,
  TeacherCahierDeTextesResult,
  TeacherAttendanceRosterResult,
  TeacherAttendanceTargetsResult,
  TeacherClassCarnetCorrespondanceResult,
  TeacherClassStudentsResult,
  TeacherCouncilDetailResult,
  TeacherClassCouncilReport,
  TeacherCouncilTargetsResult,
  TeacherEmploiDuTempsResult,
  TeacherGradebookAppreciationsResult,
  TeacherGradebookCatalogResult,
  TeacherGradebookNotesResult,
  TeacherLslClassesResult,
  TeacherLslStudentDetailResult,
  TeacherMessageDetailResult,
  TeacherMessagesResult,
  TeacherNoteSettingsResult,
  TeacherRoomsResult,
  TeacherStudentCarnetCorrespondanceResult,
  TeacherStudentNotesResult,
} from "../ecoledirecte/data/service.js";
import { log } from "../ecoledirecte/logging.js";

// ── Schemas ────────────────────────────────────────────────────

const messageFieldsSchema = {
  mailbox: z.enum(["received", "sent", "archived", "draft"]).optional(),
  folderId: z.number().int().min(0).optional(),
  query: z.string().optional(),
  page: z.number().int().min(0).optional(),
  itemsPerPage: z.number().int().min(1).max(100).optional(),
};

const messageQuerySchema = {
  accountId: z.number().int().positive().optional(),
  ...messageFieldsSchema,
};

const familyMessageDetailQuerySchema = {
  accountId: z.number().int().positive().optional(),
  messageId: z.number().int().positive(),
  messagesYear: z.string().optional(),
};

const studentTargetSchema = z.object({
  studentId: z.number().int().positive(),
  accountId: z.number().int().positive().optional(),
});

const studentsSchema = {
  students: z.array(studentTargetSchema).optional(),
};

const singleStudentQuerySchema = {
  accountId: z.number().int().positive().optional(),
  studentId: z.number().int().positive().optional(),
};

const cahierDeTextesAttachmentQuerySchema = {
  ...singleStudentQuerySchema,
  date: z.string(),
  homeworkId: z.number().int().positive(),
  attachmentKind: z.enum([
    "homework-resource",
    "homework-document",
    "homework-submitted",
    "lesson-document",
  ]),
  attachmentIndex: z.number().int().min(0),
};

const studentPhotoQuerySchema = {
  accountId: z.number().int().positive().optional(),
  studentId: z.number().int().positive().optional(),
  classId: z.number().int().positive().optional(),
};

const familyDocumentDownloadQuerySchema = {
  accountId: z.number().int().positive().optional(),
  documentId: z.number().int().positive(),
  category: z.enum([
    "factures",
    "notes",
    "viescolaire",
    "administratifs",
    "inscriptions",
    "entreprises",
  ]),
};

const teacherQuerySchema = {
  accountId: z.number().int().positive().optional(),
};

const teacherMessageFieldsSchema = {
  ...teacherQuerySchema,
  ...messageFieldsSchema,
};

const teacherMessageDetailQuerySchema = {
  ...teacherQuerySchema,
  messageId: z.number().int().positive(),
  messagesYear: z.string().optional(),
  mode: z.enum(["destinataire", "expediteur"]).optional(),
};

const teacherEmploiDuTempsQuerySchema = {
  ...teacherQuerySchema,
  dateDebut: z.string(),
  dateFin: z.string(),
};

const teacherClassStudentsQuerySchema = {
  ...teacherQuerySchema,
  classId: z.number().int().positive(),
};

const teacherClassCarnetCorrespondanceQuerySchema = {
  ...teacherQuerySchema,
  classId: z.number().int().positive(),
  showAll: z.boolean().optional(),
};

const teacherStudentCarnetCorrespondanceQuerySchema = {
  ...teacherQuerySchema,
  studentId: z.number().int().positive(),
  schoolYear: z.string().optional(),
};

const teacherStudentNotesQuerySchema = {
  ...teacherQuerySchema,
  studentId: z.number().int().positive(),
  periodCode: z.string().min(1).optional(),
};

const teacherClassCouncilReportQuerySchema = {
  ...teacherQuerySchema,
  entityId: z.number().int().positive(),
  entityType: z.enum(["C", "G"]).optional(),
  periodCode: z.string().min(1),
  studentOffset: z.number().int().min(0).optional(),
  studentLimit: z.number().int().positive().optional(),
};

const teacherCahierDeTextesQuerySchema = {
  ...teacherQuerySchema,
  dateDebut: z.string(),
  dateFin: z.string(),
  entityId: z.number().int().positive().optional(),
  entityType: z.enum(["C", "G"]).optional(),
  subjectCode: z.string().min(1).optional(),
};

const teacherLslStudentDetailQuerySchema = {
  ...teacherQuerySchema,
  classId: z.number().int().positive(),
  studentId: z.number().int().positive(),
};

const teacherAttendanceRosterQuerySchema = {
  ...teacherQuerySchema,
  entityId: z.number().int().positive(),
  entityType: z.enum(["C", "G"]).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
};

const teacherCouncilDetailQuerySchema = {
  ...teacherQuerySchema,
  entityId: z.number().int().positive(),
  entityType: z.enum(["C", "G"]).optional(),
  periodCode: z.string().min(1),
};

const teacherGradebookDetailQuerySchema = {
  ...teacherQuerySchema,
  entityId: z.number().int().positive(),
  entityType: z.enum(["C", "G"]).optional(),
  periodCode: z.string().min(1),
  subjectCode: z.string().min(1),
  subSubjectCode: z.string().optional(),
};

// ── Serialization ──────────────────────────────────────────────

let pending: Promise<unknown> = Promise.resolve();

function serialize<T>(fn: () => Promise<T>): Promise<T> {
  const next = pending.then(() => fn());
  pending = next.then(
    () => {},
    () => {},
  );
  return next;
}

// ── Multi-student helpers ──────────────────────────────────────

interface StudentTarget {
  studentId: number;
  accountId?: number;
}

type McpToolResult = {
  content: Array<{ type: "text"; text: string }>;
  isError: boolean;
};

async function resolveStudentTargets(
  data: EdDataService,
  students?: StudentTarget[],
): Promise<DataResult<StudentTarget[]>> {
  if (students && students.length > 0) {
    return { ok: true, data: students };
  }
  const all = await data.listAllStudents();
  if (!all.ok) return all;
  return {
    ok: true,
    data: all.data.map((s) => ({ studentId: s.id, accountId: s.accountId })),
  };
}

async function forEachStudent(
  data: EdDataService,
  students: StudentTarget[] | undefined,
  callAndFormat: (target: StudentTarget) => Promise<McpToolResult>,
): Promise<McpToolResult> {
  const targets = await resolveStudentTargets(data, students);
  if (!targets.ok) return failureResult(targets);

  const parts: string[] = [];
  let anySuccess = false;

  for (const target of targets.data) {
    const result = await callAndFormat(target);
    parts.push(result.content[0].text);
    if (!result.isError) anySuccess = true;
  }

  return {
    content: [{ type: "text" as const, text: parts.join("\n\n---\n\n") }],
    isError: !anySuccess,
  };
}

// ── Tool registration ──────────────────────────────────────────

export function registerDataTools(server: McpServer, data: EdDataService): void {
  server.tool(
    "get_family_documents",
    "Get family-level documents grouped by category (factures, notes, vie scolaire, administratifs, inscriptions, entreprises)",
    { accountId: z.number().int().positive().optional() },
    async (args) => serialize(async () => {
      log("info", "get_family_documents tool invoked");
      const result = await data.getFamilyDocuments(args);
      return resultForFamilyDocuments(result);
    }),
  );

  server.tool(
    "download_family_document",
    "Download a family document (bulletin, certificat, facture, etc.) by its id and category. Use get_family_documents first to list available documents.",
    familyDocumentDownloadQuerySchema,
    async (args) => serialize(async () => {
      log("info", "download_family_document tool invoked");
      const result = await data.downloadFamilyDocument(args);
      return resultForFamilyDocumentDownload(result);
    }),
  );

  server.tool(
    "download_student_photo",
    "Download a student's photo as an image. Family accounts: pass studentId (and accountId if needed). Teacher or personnel accounts: pass both classId and studentId (see get_teacher_class_students). Returns the picture itself plus its metadata.",
    studentPhotoQuerySchema,
    async (args) => serialize(async () => {
      log("info", "download_student_photo tool invoked");
      const result = await data.downloadStudentPhoto(args);
      return resultForStudentPhoto(result);
    }),
  );

  server.tool(
    "list_family_invoices",
    "List family-level invoices and signature documents",
    { accountId: z.number().int().positive().optional() },
    async (args) => serialize(async () => {
      log("info", "list_family_invoices tool invoked");
      const result = await data.listFamilyInvoices(args);
      return resultForFamilyInvoices(result);
    }),
  );

  server.tool(
    "list_family_messages",
    "List family-level messages for the authenticated EcoleDirecte family account",
    messageQuerySchema,
    async (args) => serialize(async () => {
      log("info", "list_family_messages tool invoked");
      const result = await data.listFamilyMessages(args);
      return resultForFamilyMessages(result);
    }),
  );

  server.tool(
    "get_family_message_detail",
    "Get the full content of a selected family message. This mirrors opening the message in EcoleDirecte and may mark it as read.",
    familyMessageDetailQuerySchema,
    async (args) => serialize(async () => {
      log("info", "get_family_message_detail tool invoked");
      const result = await data.getFamilyMessageDetail(args);
      return resultForFamilyMessageDetail(result);
    }),
  );

  server.tool(
    "list_student_messages",
    "List student-level messages for one or more students. Omit students to query all known students sequentially.",
    { ...studentsSchema, ...messageFieldsSchema },
    async (args) => serialize(async () => {
      log("info", "list_student_messages tool invoked");
      return forEachStudent(data, args.students, async (t) =>
        resultForStudentMessages(
          await data.listStudentMessages({
            ...t,
            mailbox: args.mailbox,
            folderId: args.folderId,
            query: args.query,
            page: args.page,
            itemsPerPage: args.itemsPerPage,
          }),
        ),
      );
    }),
  );

  server.tool(
    "get_student_notes",
    "Get student notes and period averages for one or more students. Omit students to query all known students sequentially.",
    { ...studentsSchema, periodCode: z.string().optional() },
    async (args) => serialize(async () => {
      log("info", "get_student_notes tool invoked");
      return forEachStudent(data, args.students, async (t) =>
        resultForStudentNotes(
          await data.getStudentNotes({ ...t, periodCode: args.periodCode }),
        ),
      );
    }),
  );

  server.tool(
    "get_student_profile",
    "Get identity and class metadata for one or more students. Omit students to query all known students sequentially.",
    { ...studentsSchema, schoolYear: z.string().optional() },
    async (args) => serialize(async () => {
      log("info", "get_student_profile tool invoked");
      return forEachStudent(data, args.students, async (t) =>
        resultForStudentProfile(
          await data.getStudentProfile({ ...t, schoolYear: args.schoolYear }),
        ),
      );
    }),
  );

  server.tool(
    "get_student_cahier_de_textes",
    "Get student homework grouped by day for one or more students. Omit students to query all known students sequentially.",
    { ...studentsSchema, date: z.string().optional() },
    async (args) => serialize(async () => {
      log("info", "get_student_cahier_de_textes tool invoked");
      return forEachStudent(data, args.students, async (t) =>
        resultForStudentCahierDeTextes(
          await data.getStudentCahierDeTextes({ ...t, date: args.date }),
        ),
      );
    }),
  );

  server.tool(
    "get_student_cahier_de_textes_day",
    "Get detailed homework and lesson content for one or more students on a specific date. Omit students to query all known students sequentially.",
    { ...studentsSchema, date: z.string() },
    async (args) => serialize(async () => {
      log("info", "get_student_cahier_de_textes_day tool invoked");
      return forEachStudent(data, args.students, async (t) =>
        resultForStudentCahierDeTextesDay(
          await data.getStudentCahierDeTextesDay({ ...t, date: args.date }),
        ),
      );
    }),
  );

  server.tool(
    "download_student_cahier_de_textes_attachment",
    "Download a selected homework or lesson attachment from a student's cahier de textes day detail",
    cahierDeTextesAttachmentQuerySchema,
    async (args) => serialize(async () => {
      log("info", "download_student_cahier_de_textes_attachment tool invoked");
      const result = await data.downloadStudentCahierDeTextesAttachment(args);
      return resultForStudentCahierDeTextesAttachment(result);
    }),
  );

  server.tool(
    "get_student_vie_scolaire",
    "Get student absences, dispenses, sanctions, and related vie scolaire settings for one or more students. Omit students to query all known students sequentially.",
    studentsSchema,
    async (args) => serialize(async () => {
      log("info", "get_student_vie_scolaire tool invoked");
      return forEachStudent(data, args.students, async (t) =>
        resultForStudentVieScolaire(await data.getStudentVieScolaire(t)),
      );
    }),
  );

  server.tool(
    "list_student_carnet_correspondance",
    "List carnet de correspondance entries for one or more students. Omit students to query all known students sequentially.",
    studentsSchema,
    async (args) => serialize(async () => {
      log("info", "list_student_carnet_correspondance tool invoked");
      return forEachStudent(data, args.students, async (t) =>
        resultForStudentCarnetCorrespondance(
          await data.listStudentCarnetCorrespondance(t),
        ),
      );
    }),
  );

  server.tool(
    "list_student_sessions_rdv",
    "List appointment sessions and invitee metadata for one or more students. Omit students to query all known students sequentially.",
    studentsSchema,
    async (args) => serialize(async () => {
      log("info", "list_student_sessions_rdv tool invoked");
      return forEachStudent(data, args.students, async (t) =>
        resultForStudentSessionsRdv(
          await data.listStudentSessionsRdv(t),
        ),
      );
    }),
  );

  server.tool(
    "get_class_vie_de_la_classe",
    "Get class-level vie de la classe data for one or more students' classes. Omit students to query all known students sequentially.",
    studentsSchema,
    async (args) => serialize(async () => {
      log("info", "get_class_vie_de_la_classe tool invoked");
      return forEachStudent(data, args.students, async (t) =>
        resultForClassVieDeLaClasse(await data.getClassVieDeLaClasse(t)),
      );
    }),
  );

  server.tool(
    "get_student_emploi_du_temps",
    "Get student timetable events grouped by day for one or more students. Fetches the week ahead by default; pass dateDebut/dateFin (YYYY-MM-DD) for another window, or date for a single day. Omit students to query all known students sequentially.",
    {
      ...studentsSchema,
      date: z.string().optional(),
      dateDebut: z.string().optional(),
      dateFin: z.string().optional(),
    },
    async (args) => serialize(async () => {
      log("info", "get_student_emploi_du_temps tool invoked");
      return forEachStudent(data, args.students, async (t) =>
        resultForStudentEmploiDuTemps(
          await data.getStudentEmploiDuTemps({
            ...t,
            date: args.date,
            dateDebut: args.dateDebut,
            dateFin: args.dateFin,
          }),
        ),
      );
    }),
  );

  // ── Teacher tools ──────────────────────────────────────────

  server.tool(
    "list_teacher_messages",
    "List messages for the teacher account. Requires a teacher (type P) profile.",
    teacherMessageFieldsSchema,
    async (args) => serialize(async () => {
      log("info", "list_teacher_messages tool invoked");
      const result = await data.listTeacherMessages(args);
      return resultForTeacherMessages(result);
    }),
  );

  server.tool(
    "get_teacher_message_detail",
    "Get the full content of a selected teacher message. This mirrors opening the message in the teacher messagerie and may mark it as read.",
    teacherMessageDetailQuerySchema,
    async (args) => serialize(async () => {
      log("info", "get_teacher_message_detail tool invoked");
      const result = await data.getTeacherMessageDetail(args);
      return resultForTeacherMessageDetail(result);
    }),
  );

  server.tool(
    "get_teacher_emploi_du_temps",
    "Get teacher timetable for a date range. Requires a teacher (type P) profile.",
    teacherEmploiDuTempsQuerySchema,
    async (args) => serialize(async () => {
      log("info", "get_teacher_emploi_du_temps tool invoked");
      const result = await data.getTeacherEmploiDuTemps(args);
      return resultForTeacherEmploiDuTemps(result);
    }),
  );

  server.tool(
    "list_teacher_classes",
    "List classes assigned to the teacher from account metadata. No API call needed.",
    teacherQuerySchema,
    async (args) => serialize(async () => {
      log("info", "list_teacher_classes tool invoked");
      const result = await data.listTeacherClasses(args);
      return resultForTeacherClasses(result);
    }),
  );

  server.tool(
    "get_teacher_class_students",
    "Get the roster of students in a specific class. Use list_teacher_classes to find classId.",
    teacherClassStudentsQuerySchema,
    async (args) => serialize(async () => {
      log("info", "get_teacher_class_students tool invoked");
      const result = await data.getTeacherClassStudents(args);
      return resultForTeacherClassStudents(result);
    }),
  );

  server.tool(
    "get_teacher_class_carnet_correspondance",
    "Get the teacher carnet de correspondance overview for a class, including the roster, correspondence entries, sanction or incident requests, and follow-up categories. Use list_teacher_classes first to find classId.",
    teacherClassCarnetCorrespondanceQuerySchema,
    async (args) => serialize(async () => {
      log("info", "get_teacher_class_carnet_correspondance tool invoked");
      const result = await data.getTeacherClassCarnetCorrespondance(args);
      return resultForTeacherClassCarnetCorrespondance(result);
    }),
  );

  server.tool(
    "get_teacher_student_carnet_correspondance",
    "Get the teacher-side carnet de correspondance student modal data: profile, correspondence history, school-life data, and RDV sessions. Use get_teacher_class_carnet_correspondance or get_teacher_class_students first to find studentId.",
    teacherStudentCarnetCorrespondanceQuerySchema,
    async (args) => serialize(async () => {
      log("info", "get_teacher_student_carnet_correspondance tool invoked");
      const result = await data.getTeacherStudentCarnetCorrespondance(args);
      return resultForTeacherStudentCarnetCorrespondance(result);
    }),
  );

  server.tool(
    "get_teacher_student_notes",
    "Get notes, period averages, per-subject disciplines with teacher appreciations, and council decisions for a student in the teacher's classes. Use get_teacher_class_students first to find studentId. Omit periodCode to get all periods.",
    teacherStudentNotesQuerySchema,
    async (args) => serialize(async () => {
      log("info", "get_teacher_student_notes tool invoked");
      const result = await data.getTeacherStudentNotes(args);
      return resultForTeacherStudentNotes(result);
    }),
  );

  server.tool(
    "get_teacher_class_council_report",
    "Get a whole class's council report for one period in a single call: every student with general average, rank, per-subject average, class average and teacher appreciations, plus class appreciations. Works for teacher and personnel (direction) accounts. Use list_teacher_council_targets to find entityId and periodCode. Reads one notes sheet per student, so it can take a while for a large class. Teachers, class average and class appreciation are listed once per subject in `subjects`; use studentOffset/studentLimit to page through a large class.",
    teacherClassCouncilReportQuerySchema,
    async (args) => serialize(async () => {
      log("info", "get_teacher_class_council_report tool invoked");
      const result = await data.getTeacherClassCouncilReport(args);
      return resultForTeacherClassCouncilReport(result);
    }),
  );

  server.tool(
    "list_teacher_attendance_targets",
    "List teacher attendance classes, groups, and suggested time slots. Uses account metadata plus the attendance grid exposed by niveauxListe.",
    teacherQuerySchema,
    async (args) => serialize(async () => {
      log("info", "list_teacher_attendance_targets tool invoked");
      const result = await data.listTeacherAttendanceTargets(args);
      return resultForTeacherAttendanceTargets(result);
    }),
  );

  server.tool(
    "get_teacher_cahier_de_textes",
    "Get teacher cahier de textes session slots for a date range, with inline homework and lesson-content details. Optional filters let you narrow the results to one class or group and subject.",
    teacherCahierDeTextesQuerySchema,
    async (args) => serialize(async () => {
      log("info", "get_teacher_cahier_de_textes tool invoked");
      const result = await data.getTeacherCahierDeTextes(args);
      return resultForTeacherCahierDeTextes(result);
    }),
  );

  server.tool(
    "get_teacher_attendance_roster",
    "Get the teacher attendance roster for a selected class or group and time window. Use list_teacher_attendance_targets first to find entityId, entityType, and suggested slots.",
    teacherAttendanceRosterQuerySchema,
    async (args) => serialize(async () => {
      log("info", "get_teacher_attendance_roster tool invoked");
      const result = await data.getTeacherAttendanceRoster(args);
      return resultForTeacherAttendanceRoster(result);
    }),
  );

  server.tool(
    "list_teacher_rooms",
    "List available rooms for the teacher's establishment.",
    teacherQuerySchema,
    async (args) => serialize(async () => {
      log("info", "list_teacher_rooms tool invoked");
      const result = await data.listTeacherRooms(args);
      return resultForTeacherRooms(result);
    }),
  );

  server.tool(
    "get_teacher_note_settings",
    "Get grading configuration (composantes, types de devoirs, paramètres) for the teacher.",
    teacherQuerySchema,
    async (args) => serialize(async () => {
      log("info", "get_teacher_note_settings tool invoked");
      const result = await data.getTeacherNoteSettings(args);
      return resultForTeacherNoteSettings(result);
    }),
  );

  server.tool(
    "get_teacher_gradebook_catalog",
    "Get the full gradebook navigation catalog: establishments, classes, groups, periods, subjects, council dates, and attendance grid. Requires a teacher (type P) profile.",
    teacherQuerySchema,
    async (args) => serialize(async () => {
      log("info", "get_teacher_gradebook_catalog tool invoked");
      const result = await data.getTeacherGradebookCatalog(args);
      return resultForTeacherGradebookCatalog(result);
    }),
  );

  server.tool(
    "get_teacher_gradebook_notes",
    "Get a teacher gradebook note grid for a selected class or group, period, and subject. Use get_teacher_gradebook_catalog first to find entityId, entityType, periodCode, and subjectCode.",
    teacherGradebookDetailQuerySchema,
    async (args) => serialize(async () => {
      log("info", "get_teacher_gradebook_notes tool invoked");
      const result = await data.getTeacherGradebookNotes(args);
      return resultForTeacherGradebookNotes(result);
    }),
  );

  server.tool(
    "get_teacher_gradebook_appreciations",
    "Get teacher gradebook appreciation data plus predefined appreciation templates for a selected class or group and subject. Use get_teacher_gradebook_catalog first to find entityId, entityType, periodCode, and subjectCode.",
    teacherGradebookDetailQuerySchema,
    async (args) => serialize(async () => {
      log("info", "get_teacher_gradebook_appreciations tool invoked");
      const result = await data.getTeacherGradebookAppreciations(args);
      return resultForTeacherGradebookAppreciations(result);
    }),
  );

  server.tool(
    "list_teacher_council_targets",
    "List principal-professor council classes and their available periods. Uses niveauxListe and follows the observed ConseilDeClasse target filter.",
    teacherQuerySchema,
    async (args) => serialize(async () => {
      log("info", "list_teacher_council_targets tool invoked");
      const result = await data.listTeacherCouncilTargets(args);
      return resultForTeacherCouncilTargets(result);
    }),
  );

  server.tool(
    "list_teacher_lsl_classes",
    "List teacher LSL / Parcoursup classes, student choices, subject catalogs, and the shared appreciation or notation catalogs returned by the LSL screen.",
    teacherQuerySchema,
    async (args) => serialize(async () => {
      log("info", "list_teacher_lsl_classes tool invoked");
      const result = await data.listTeacherLslClasses(args);
      return resultForTeacherLslClasses(result);
    }),
  );

  server.tool(
    "get_teacher_lsl_student_detail",
    "Get a scoped LSL / Parcoursup student detail from the teacher screen, including subject appreciations, competencies, exam opinions, engagements, and notation labels. Use list_teacher_lsl_classes first to find classId and studentId.",
    teacherLslStudentDetailQuerySchema,
    async (args) => serialize(async () => {
      log("info", "get_teacher_lsl_student_detail tool invoked");
      const result = await data.getTeacherLslStudentDetail(args);
      return resultForTeacherLslStudentDetail(result);
    }),
  );

  server.tool(
    "get_teacher_council_detail",
    "Get teacher council student rows, mention options, class appreciation settings, and predefined appreciation templates for a selected class and period. Use list_teacher_council_targets first to find entityId and periodCode.",
    teacherCouncilDetailQuerySchema,
    async (args) => serialize(async () => {
      log("info", "get_teacher_council_detail tool invoked");
      const result = await data.getTeacherCouncilDetail(args);
      return resultForTeacherCouncilDetail(result);
    }),
  );
}

function resultForFamilyDocuments(result: Awaited<ReturnType<EdDataService["getFamilyDocuments"]>>) {
  if (!result.ok) return failureResult(result);
  const summary = `${result.data.totalDocuments} documents across ${countNonEmptyCategories(result.data)} categories for ${result.data.family.name}.`;
  return successResult(summary, result.data);
}

function resultForFamilyDocumentDownload(result: Awaited<ReturnType<EdDataService["downloadFamilyDocument"]>>) {
  if (!result.ok) return failureResult(result);
  const fileLabel = result.data.fileName ?? result.data.label ?? `document ${result.data.documentId}`;
  const summary = `Downloaded ${result.data.category} document "${fileLabel}" for ${result.data.family.name}.`;
  return successResult(summary, result.data);
}

function resultForStudentPhoto(result: Awaited<ReturnType<EdDataService["downloadStudentPhoto"]>>) {
  if (!result.ok) return failureResult(result);
  const { contentBase64, ...metadata } = result.data;
  const summary = `Downloaded the photo of ${result.data.student.name} (${result.data.mimeType}, ${result.data.contentLength} bytes).`;
  return {
    content: [
      { type: "text" as const, text: `${summary}\n\n${JSON.stringify(metadata, null, 2)}` },
      { type: "image" as const, data: contentBase64, mimeType: result.data.mimeType },
    ],
    isError: false,
  };
}

function resultForFamilyInvoices(result: Awaited<ReturnType<EdDataService["listFamilyInvoices"]>>) {
  if (!result.ok) return failureResult(result);
  const summary = `${result.data.invoices.length} invoices for ${result.data.family.name}.`;
  return successResult(summary, result.data);
}

function resultForFamilyMessages(result: Awaited<ReturnType<EdDataService["listFamilyMessages"]>>) {
  if (!result.ok) return failureResult(result);
  const summary = `${result.data.messages.length} family messages for ${result.data.family.name} in ${result.data.mailbox}.`;
  return successResult(summary, result.data);
}

function resultForFamilyMessageDetail(
  result: Awaited<ReturnType<EdDataService["getFamilyMessageDetail"]>>,
) {
  if (!result.ok) return failureResult(result);
  const sender = result.data.from?.name ?? "unknown sender";
  const summary = `Loaded family message "${result.data.subject}" from ${sender} for ${result.data.family.name}.`;
  return successResult(summary, result.data);
}

function resultForStudentMessages(result: Awaited<ReturnType<EdDataService["listStudentMessages"]>>) {
  if (!result.ok) return failureResult(result);
  const summary = `${result.data.messages.length} student messages for ${result.data.student.name} in ${result.data.mailbox}.`;
  return successResult(summary, result.data);
}

function resultForStudentNotes(result: Awaited<ReturnType<EdDataService["getStudentNotes"]>>) {
  if (!result.ok) return failureResult(result);
  const summary = `${result.data.grades.length} grades across ${result.data.periods.length} periods for ${result.data.student.name}.`;
  return successResult(summary, result.data);
}

function resultForStudentProfile(result: Awaited<ReturnType<EdDataService["getStudentProfile"]>>) {
  if (!result.ok) return failureResult(result);
  const classLabel = result.data.classLabel ?? result.data.student.className ?? "unknown class";
  const summary = `Profile for ${result.data.fullName} in ${classLabel}.`;
  return successResult(summary, result.data);
}

function resultForStudentCahierDeTextes(
  result: Awaited<ReturnType<EdDataService["getStudentCahierDeTextes"]>>,
) {
  if (!result.ok) return failureResult(result);
  const summary = `${result.data.totalAssignments} homework assignments across ${result.data.days.length} days for ${result.data.student.name}.`;
  return successResult(summary, result.data);
}

function resultForStudentCahierDeTextesDay(
  result: Awaited<ReturnType<EdDataService["getStudentCahierDeTextesDay"]>>,
) {
  if (!result.ok) return failureResult(result);
  const summary = `${result.data.homeworkCount} homework entries and ${result.data.lessonContentCount} lesson content entries for ${result.data.student.name} on ${result.data.date}.`;
  return successResult(summary, result.data);
}

function resultForStudentCahierDeTextesAttachment(
  result: Awaited<ReturnType<EdDataService["downloadStudentCahierDeTextesAttachment"]>>,
) {
  if (!result.ok) return failureResult(result);
  const fileLabel = result.data.fileName ?? result.data.attachment.name ?? `attachment ${result.data.attachmentIndex}`;
  const summary = `Downloaded ${result.data.attachmentKind} ${fileLabel} for ${result.data.student.name} on ${result.data.date}.`;
  return successResult(summary, result.data);
}

function resultForStudentVieScolaire(
  result: Awaited<ReturnType<EdDataService["getStudentVieScolaire"]>>,
) {
  if (!result.ok) return failureResult(result);
  const summary = `${result.data.absencesRetards.length} absences or retards, ${result.data.dispenses.length} dispenses, and ${result.data.sanctionsEncouragements.length} sanctions or encouragements for ${result.data.student.name}.`;
  return successResult(summary, result.data);
}

function resultForStudentCarnetCorrespondance(
  result: Awaited<ReturnType<EdDataService["listStudentCarnetCorrespondance"]>>,
) {
  if (!result.ok) return failureResult(result);
  const summary = `${result.data.correspondences.length} carnet de correspondance entries for ${result.data.student.name}.`;
  return successResult(summary, result.data);
}

function resultForStudentSessionsRdv(
  result: Awaited<ReturnType<EdDataService["listStudentSessionsRdv"]>>,
) {
  if (!result.ok) return failureResult(result);
  const summary = `${result.data.sessions.length} appointment sessions for ${result.data.student.name}.`;
  return successResult(summary, result.data);
}

function resultForClassVieDeLaClasse(
  result: Awaited<ReturnType<EdDataService["getClassVieDeLaClasse"]>>,
) {
  if (!result.ok) return failureResult(result);
  const classLabel = result.data.class.name ?? result.data.class.code ?? `class ${result.data.class.id}`;
  const summary = result.data.empty
    ? `No vie de la classe sections are available for ${classLabel}.`
    : `${result.data.sectionKeys.length} vie de la classe sections for ${classLabel}.`;
  return successResult(summary, result.data);
}

function resultForStudentEmploiDuTemps(
  result: Awaited<ReturnType<EdDataService["getStudentEmploiDuTemps"]>>,
) {
  if (!result.ok) return failureResult(result);
  const summary = `${result.data.totalEvents} timetable events across ${result.data.days.length} days for ${result.data.student.name}.`;
  return successResult(summary, result.data);
}

// ── Teacher result formatters ──────────────────────────────────

function resultForTeacherMessages(
  result: Awaited<ReturnType<EdDataService["listTeacherMessages"]>>,
) {
  if (!result.ok) return failureResult(result);
  const summary = `${result.data.messages.length} teacher messages for ${result.data.teacher.name} in ${result.data.mailbox}.`;
  return successResult(summary, result.data);
}

function resultForTeacherMessageDetail(
  result: Awaited<ReturnType<EdDataService["getTeacherMessageDetail"]>>,
) {
  if (!result.ok) return failureResult(result);
  const sender = result.data.from?.name ?? "unknown sender";
  const summary = `Loaded teacher message "${result.data.subject}" from ${sender} for ${result.data.teacher.name}.`;
  return successResult(summary, result.data);
}

function resultForTeacherEmploiDuTemps(
  result: Awaited<ReturnType<EdDataService["getTeacherEmploiDuTemps"]>>,
) {
  if (!result.ok) return failureResult(result);
  const summary = `${result.data.totalEvents} timetable events across ${result.data.days.length} days for ${result.data.teacher.name}.`;
  return successResult(summary, result.data);
}

function resultForTeacherClasses(
  result: Awaited<ReturnType<EdDataService["listTeacherClasses"]>>,
) {
  if (!result.ok) return failureResult(result);
  const count = result.data.classes?.length ?? 0;
  const summary = `${count} class(es) assigned to ${result.data.teacher.name}.`;
  return successResult(summary, result.data);
}

function resultForTeacherClassStudents(
  result: Awaited<ReturnType<EdDataService["getTeacherClassStudents"]>>,
) {
  if (!result.ok) return failureResult(result);
  const summary = `${result.data.students.length} students in class for ${result.data.teacher.name}.`;
  return successResult(summary, result.data);
}

function resultForTeacherClassCarnetCorrespondance(
  result: Awaited<ReturnType<EdDataService["getTeacherClassCarnetCorrespondance"]>>,
) {
  if (!result.ok) return failureResult(result);
  const classLabel = result.data.class.name ?? result.data.class.code ?? `class ${result.data.class.id}`;
  const summary = `Teacher carnet de correspondance for ${classLabel}: ${result.data.studentCount} student(s), ${result.data.correspondenceCount} correspondence entr${result.data.correspondenceCount === 1 ? "y" : "ies"}, ${result.data.disciplinaryRequestCount} request(s), and ${result.data.followUpCount} follow-up(s).`;
  return successResult(summary, result.data);
}

function resultForTeacherStudentCarnetCorrespondance(
  result: Awaited<ReturnType<EdDataService["getTeacherStudentCarnetCorrespondance"]>>,
) {
  if (!result.ok) return failureResult(result);
  const summary = `Teacher student carnet detail for ${result.data.student.name}: ${result.data.carnet.correspondences.length} correspondence entr${result.data.carnet.correspondences.length === 1 ? "y" : "ies"}, ${result.data.carnet.followUps.length} follow-up(s), ${result.data.schoolLife.absencesRetards.length} absence(s) or retard(s), and ${result.data.sessionsRdv.sessions.length} appointment session(s).`;
  return successResult(summary, result.data);
}

function resultForTeacherStudentNotes(
  result: Awaited<ReturnType<EdDataService["getTeacherStudentNotes"]>>,
) {
  if (!result.ok) return failureResult(result);
  const totalDisciplines = result.data.periods.reduce(
    (sum, p) => sum + p.disciplines.length, 0,
  );
  const summary = `${result.data.grades.length} grades across ${result.data.periods.length} periods (${totalDisciplines} subject disciplines) for ${result.data.student.name}.`;
  return successResult(summary, result.data);
}

function resultForTeacherClassCouncilReport(
  result: Awaited<ReturnType<EdDataService["getTeacherClassCouncilReport"]>>,
) {
  if (!result.ok) return failureResult(result);
  const label = result.data.target.label ?? result.data.target.code ?? `class ${result.data.target.id}`;
  const gaps = result.data.failures.length > 0 ? ` ${result.data.failures.length} student sheet(s) could not be read.` : "";
  const summary = `Council report for ${label} (${result.data.selectedPeriod.code}): ${result.data.students.length}/${result.data.studentCount} student(s) from offset ${result.data.studentOffset}.${gaps}`;
  // A whole class is large; compact JSON keeps it under the client's result size limit.
  return successResult(summary, result.data, { compact: true });
}

function resultForTeacherAttendanceTargets(
  result: Awaited<ReturnType<EdDataService["listTeacherAttendanceTargets"]>>,
) {
  if (!result.ok) return failureResult(result);
  const summary = `Attendance targets for ${result.data.teacher.name}: ${result.data.classes.length} class(es), ${result.data.groups.length} group(s), ${result.data.suggestedSlots.length} suggested slot(s).`;
  return successResult(summary, result.data);
}

function resultForTeacherCahierDeTextes(
  result: Awaited<ReturnType<EdDataService["getTeacherCahierDeTextes"]>>,
) {
  if (!result.ok) return failureResult(result);
  const summary = `Teacher cahier de textes for ${result.data.teacher.name}: ${result.data.slotCount} slot(s), ${result.data.homeworkCount} with homework, and ${result.data.lessonContentCount} with lesson content from ${result.data.dateDebut} to ${result.data.dateFin}.`;
  return successResult(summary, result.data);
}

function resultForTeacherAttendanceRoster(
  result: Awaited<ReturnType<EdDataService["getTeacherAttendanceRoster"]>>,
) {
  if (!result.ok) return failureResult(result);
  const targetLabel = result.data.target.label ?? result.data.target.code ?? `${result.data.target.entityType} ${result.data.target.id}`;
  const stageCount = result.data.students.filter((student) => student.inStage).length;
  const dispensedCount = result.data.students.filter((student) => student.dispensed).length;
  const absentBeforeCount = result.data.students.filter((student) => student.absentBefore).length;
  const attendanceStatus = result.data.attendanceCall.completed
    ? `already recorded${result.data.attendanceCall.recordedAt ? ` at ${result.data.attendanceCall.recordedAt}` : ""}`
    : "not yet recorded";
  const summary = `Attendance roster for ${result.data.teacher.name}: ${result.data.studentCount} student(s) for ${targetLabel} at ${result.data.selectedSlot.start}-${result.data.selectedSlot.end}; ${attendanceStatus}, ${absentBeforeCount} previously absent, ${dispensedCount} dispensed, ${stageCount} in stage.`;
  return successResult(summary, result.data);
}

function resultForTeacherRooms(
  result: Awaited<ReturnType<EdDataService["listTeacherRooms"]>>,
) {
  if (!result.ok) return failureResult(result);
  const summary = `${result.data.rooms.length} rooms available for ${result.data.teacher.name}.`;
  return successResult(summary, result.data);
}

function resultForTeacherNoteSettings(
  result: Awaited<ReturnType<EdDataService["getTeacherNoteSettings"]>>,
) {
  if (!result.ok) return failureResult(result);
  const summary = `Note settings loaded for ${result.data.teacher.name}: ${result.data.components.length} components, ${result.data.homeworkTypes.length} homework types.`;
  return successResult(summary, result.data);
}

function resultForTeacherGradebookCatalog(
  result: Awaited<ReturnType<EdDataService["getTeacherGradebookCatalog"]>>,
) {
  if (!result.ok) return failureResult(result);
  const estabCount = result.data.establishments.length;
  const classCount = result.data.establishments.reduce((sum, e) => sum + e.classes.length, 0);
  const groupCount = result.data.establishments.reduce((sum, e) => sum + e.groups.length, 0);
  const summary = `Gradebook catalog for ${result.data.teacher.name}: ${estabCount} establishment(s), ${classCount} class(es), ${groupCount} group(s).`;
  return successResult(summary, result.data);
}

function resultForTeacherGradebookNotes(
  result: Awaited<ReturnType<EdDataService["getTeacherGradebookNotes"]>>,
) {
  if (!result.ok) return failureResult(result);
  const targetLabel = result.data.target.label ?? result.data.target.code ?? `${result.data.target.entityType} ${result.data.target.id}`;
  const subjectLabel = result.data.subject.label ?? result.data.subject.code;
  const summary = `Gradebook notes for ${result.data.teacher.name}: ${result.data.evaluationCount} evaluation(s) across ${result.data.studentCount} student(s) for ${targetLabel} / ${subjectLabel} (${result.data.selectedPeriodCode}).`;
  return successResult(summary, result.data);
}

function resultForTeacherGradebookAppreciations(
  result: Awaited<ReturnType<EdDataService["getTeacherGradebookAppreciations"]>>,
) {
  if (!result.ok) return failureResult(result);
  const targetLabel = result.data.target.label ?? result.data.target.code ?? `${result.data.target.entityType} ${result.data.target.id}`;
  const subjectLabel = result.data.subject.label ?? result.data.subject.code;
  const templateCount = result.data.predefinedAppreciations.length;
  const summary = `Gradebook appreciations for ${result.data.teacher.name}: ${result.data.studentCount} student(s) and ${templateCount} predefined appreciation(s) for ${targetLabel} / ${subjectLabel} (${result.data.selectedPeriodCode}).`;
  return successResult(summary, result.data);
}

function resultForTeacherCouncilTargets(
  result: Awaited<ReturnType<EdDataService["listTeacherCouncilTargets"]>>,
) {
  if (!result.ok) return failureResult(result);
  const periodCount = result.data.targets.reduce((sum, target) => sum + target.periods.length, 0);
  const summary = `Council targets for ${result.data.teacher.name}: ${result.data.targets.length} class(es) with ${periodCount} available period(s).`;
  return successResult(summary, result.data);
}

function resultForTeacherLslClasses(
  result: Awaited<ReturnType<EdDataService["listTeacherLslClasses"]>>,
) {
  if (!result.ok) return failureResult(result);
  const studentCount = result.data.classes.reduce((sum, entry) => sum + entry.studentCount, 0);
  const summary = `Teacher LSL / Parcoursup classes for ${result.data.teacher.name}: ${result.data.classes.length} class(es), ${studentCount} student(s), and ${result.data.notations.length} notation label(s).`;
  return successResult(summary, result.data);
}

function resultForTeacherLslStudentDetail(
  result: Awaited<ReturnType<EdDataService["getTeacherLslStudentDetail"]>>,
) {
  if (!result.ok) return failureResult(result);
  const summary = `Teacher LSL / Parcoursup student detail for ${result.data.student.name}: ${result.data.student.subjectCount} subject(s), ${result.data.student.examOpinions.length} exam opinion entr${result.data.student.examOpinions.length === 1 ? "y" : "ies"}, ${result.data.student.schoolEngagements.length + result.data.student.detailedSchoolEngagements.length} engagement entr${result.data.student.schoolEngagements.length + result.data.student.detailedSchoolEngagements.length === 1 ? "y" : "ies"}, in ${result.data.class.label}.`;
  return successResult(summary, result.data);
}

function resultForTeacherCouncilDetail(
  result: Awaited<ReturnType<EdDataService["getTeacherCouncilDetail"]>>,
) {
  if (!result.ok) return failureResult(result);
  const targetLabel = result.data.target.label ?? result.data.target.code ?? `${result.data.target.entityType} ${result.data.target.id}`;
  const mentionCount = result.data.settings.mentionOptions.length;
  const ppTemplateCount = result.data.principalProfessorPredefinedAppreciations.length;
  const teacherTemplateCount = result.data.teacherPredefinedAppreciations.length;
  const summary = `Council detail for ${result.data.teacher.name}: ${result.data.studentCount} student(s), ${mentionCount} mention option(s), ${ppTemplateCount} principal-professor template(s), and ${teacherTemplateCount} teacher template(s) for ${targetLabel} (${result.data.selectedPeriod.code}).`;
  return successResult(summary, result.data);
}

function countNonEmptyCategories(data: FamilyDocumentsResult): number {
  let count = 0;
  if (data.factures.length > 0) count++;
  if (data.notes.length > 0) count++;
  if (data.viescolaire.length > 0) count++;
  if (data.administratifs.length > 0) count++;
  if (data.inscriptions.length > 0) count++;
  if (data.entreprises.length > 0) count++;
  return count;
}

function successResult(
  summary: string,
  payload:
    | ClassVieDeLaClasseResult
    | FamilyDocumentDownloadResult
    | FamilyDocumentsResult
    | FamilyInvoicesResult
    | FamilyMessageDetailResult
    | FamilyMessagesResult
    | StudentCahierDeTextesAttachmentResult
    | StudentCahierDeTextesResult
    | StudentCahierDeTextesDayResult
    | StudentCarnetCorrespondanceResult
    | StudentEmploiDuTempsResult
    | StudentMessagesResult
    | StudentNotesResult
    | StudentProfileResult
    | StudentSessionsRdvResult
    | StudentVieScolaireResult
    | TeacherCahierDeTextesResult
    | TeacherAttendanceRosterResult
    | TeacherAttendanceTargetsResult
    | TeacherClassCarnetCorrespondanceResult
    | TeacherClassStudentsResult
    | TeacherCouncilDetailResult
    | TeacherClassCouncilReport
    | TeacherCouncilTargetsResult
    | TeacherEmploiDuTempsResult
    | TeacherGradebookAppreciationsResult
    | TeacherGradebookCatalogResult
    | TeacherGradebookNotesResult
    | TeacherLslClassesResult
    | TeacherLslStudentDetailResult
    | TeacherMessageDetailResult
    | TeacherMessagesResult
    | TeacherNoteSettingsResult
    | TeacherRoomsResult
    | TeacherStudentCarnetCorrespondanceResult
    | TeacherStudentNotesResult
    | { scope: string; teacher: { name: string }; classes: unknown },
  options: { compact?: boolean } = {},
) {
  return {
    content: [
      {
        type: "text" as const,
        text: `${summary}\n\n${JSON.stringify(payload, null, options.compact ? undefined : 2)}`,
      },
    ],
    isError: false,
  };
}

function failureResult(result: DataFailure) {
  const details = { ...result };
  return {
    content: [
      {
        type: "text" as const,
        text: `${result.error}\n\n${JSON.stringify(details, null, 2)}`,
      },
    ],
    isError: true,
  };
}