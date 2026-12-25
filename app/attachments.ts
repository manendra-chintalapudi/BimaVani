const allowed = /\.(pdf|docx?|txt)$/i;
export const maxSize = 25 * 1024 * 1024;

// shortcut: extension validation is for UI feedback; verify bytes and size in the upload API.
export function attachmentError(file: Pick<File, "name" | "size">) {
  if (!allowed.test(file.name)) return "Choose a PDF, DOC, DOCX or TXT file.";
  if (file.size === 0) return "This file is empty.";
  if (file.size > maxSize) return "Files must be 25 MB or smaller.";
  return null;
}
