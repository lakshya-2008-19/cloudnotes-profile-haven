import { Bell } from "lucide-react";
import { Label } from "@/components/ui/label";
import { REMIND_OPTIONS } from "@/lib/reminders";

interface ReminderFieldsProps {
  idPrefix: string;
  /** Value for `<input type="datetime-local">`; empty means no deadline. */
  dueText: string;
  remindMinutes: number;
  onDueChange: (value: string) => void;
  onRemindChange: (minutes: number) => void;
  disabled?: boolean;
}

const fieldClass =
  "h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";

/** Deadline + "remind me" pickers, shared by the New Note form and the note view. */
export function ReminderFields({
  idPrefix,
  dueText,
  remindMinutes,
  onDueChange,
  onRemindChange,
  disabled,
}: ReminderFieldsProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-due`} className="flex items-center gap-1.5">
          <Bell className="h-3.5 w-3.5" />
          Deadline <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <input
          id={`${idPrefix}-due`}
          type="datetime-local"
          value={dueText}
          onChange={(e) => onDueChange(e.target.value)}
          disabled={disabled}
          className={fieldClass}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-remind`}>Remind me</Label>
        <select
          id={`${idPrefix}-remind`}
          value={remindMinutes}
          onChange={(e) => onRemindChange(Number(e.target.value))}
          disabled={disabled || !dueText}
          className={fieldClass}
        >
          {REMIND_OPTIONS.map((option) => (
            <option key={option.minutes} value={option.minutes}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
