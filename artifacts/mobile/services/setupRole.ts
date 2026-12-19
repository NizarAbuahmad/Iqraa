/**
 * Whether /setup-subjects shows the teacher's own form (grades, subjects, the
 * «متابعة» button).
 *
 * A new account is asked «أنا…» first. Picking a parent switches at once, but
 * picking «طالب» only opens the age tick and a confirm button, so for that
 * moment the pill reads «طالب» while the account is still a teacher. With the
 * teacher form still live under it, a student who tapped their pill and pressed
 * «متابعة» kept a teacher account. So the form closes while that switch is
 * pending, and the only way forward is the confirm button.
 *
 * Kept out of the screen because `node --test` cannot load a React Native file.
 */
export function teacherSetupOpen(input: {
  /** A teacher editing their own teaching from Profile; there is no role question then. */
  editMode: boolean;
  /** The «أنا…» picker is on screen (student accounts on, new account). */
  pickerShown: boolean;
  /** «طالب» is selected but the switch has not been confirmed. */
  studentPending: boolean;
}): boolean {
  if (input.editMode) return true;
  return !(input.pickerShown && input.studentPending);
}
