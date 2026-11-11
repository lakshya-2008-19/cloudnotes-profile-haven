# Add document attachments to study notes

- Add an optional PDF, DOC, or DOCX upload to the new-note form, with a clear 2 MiB limit and validation feedback.
- Save attachment metadata and file data alongside the note in local storage; let students download the attached file from its note card or list row.
- Add focused tests for accepted file types and the size limit, then verify the preview and current build status.

## Technical details

- Extend the existing `Note` data shape with an optional attachment so existing saved notes remain compatible.
- Read uploads as data URLs in the browser and catch local-storage write failures with an actionable form error.
