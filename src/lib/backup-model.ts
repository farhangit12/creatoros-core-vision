import { toast } from "sonner";

/** Tells people when the main AI model was busy, because a backup can write differently. */
export function noteBackupModel(usedBackup: boolean | undefined) {
  if (usedBackup) toast.info("The main AI model was busy, so a backup model wrote this one.");
}
