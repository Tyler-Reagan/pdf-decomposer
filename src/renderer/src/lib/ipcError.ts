// Errors thrown in a main-process IPC handler reach the renderer as
// "Error invoking remote method 'channel': Error: <message>". Users should
// only see <message>.
const IPC_PREFIX = /^Error invoking remote method '[^']+': (Error: )?/;

export function ipcErrorMessage(
  err: unknown,
  fallback = "Something went wrong",
): string {
  if (err instanceof Error)
    return err.message.replace(IPC_PREFIX, "") || fallback;
  if (typeof err === "string") return err.replace(IPC_PREFIX, "") || fallback;
  return fallback;
}
