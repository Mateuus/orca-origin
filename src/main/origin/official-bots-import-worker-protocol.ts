export type OfficialBotsImportJob = {
  dataFile: string
  parsed: Record<string, unknown>
}
export type OfficialBotsImportResult = {
  changed: boolean
  parsed: Record<string, unknown>
}
export type OfficialBotsImportReply =
  | { ok: true; result: OfficialBotsImportResult }
  | { ok: false; error: string }
