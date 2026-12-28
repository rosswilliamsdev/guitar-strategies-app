/**
 * @fileoverview Sorting out a folder chosen for upload. Runs in the browser.
 */

export const MAX_FOLDER_FILES = 500;

/** The folders above a file chosen with a folder picker: "Songs/Blues" */
export function relativeFolder(file: Pick<File, "webkitRelativePath">): string {
  return file.webkitRelativePath.split("/").slice(0, -1).join("/");
}

/** Hidden files such as .DS_Store, and files inside hidden folders */
export function isHiddenFile(file: Pick<File, "webkitRelativePath">): boolean {
  return (
    file.webkitRelativePath.split("/").some((name) => name.startsWith(".")) ||
    /(^|\/)(Thumbs\.db|desktop\.ini)$/i.test(file.webkitRelativePath)
  );
}

/** Identifies a file by its place and name, however its accents are encoded. */
export const placeKey = (folder: string | null, fileName: string) =>
  `${folder ?? ""}/${fileName}`.normalize("NFC");

/** Longer waits mean the teacher is blocked, so waiting here won't help */
const MAX_WAIT_SECONDS = 60;
const MAX_TRIES = 5;

/**
 * Sends an upload, waiting and trying again when the server says there were too
 * many. A folder can easily hold more files than it accepts at once.
 */
export async function uploadWithinLimit(
  send: () => Promise<Response>,
  onWait: () => void,
  sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<Response> {
  for (let tries = 1; ; tries++) {
    const response = await send();
    const seconds = Number(response.headers.get("Retry-After"));
    if (
      response.status !== 429 ||
      tries === MAX_TRIES ||
      !seconds ||
      seconds > MAX_WAIT_SECONDS
    ) {
      return response;
    }
    onWait();
    await sleep((seconds + 1) * 1000);
  }
}
