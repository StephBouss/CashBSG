import type { UseFormRegisterReturn } from "react-hook-form";
import { countryByCode } from "@/lib/profileIdentity";
import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS, PHONE_HELP } from "@/components/forms/fieldStyles";
import { Icon } from "@/components/ui/Icon";

interface PhoneFieldProps {
  id: string;
  /** Code pays sélectionné : la pastille « 🇬🇦 +241 » le suit. */
  pays: string;
  telephone: UseFormRegisterReturn;
  /** Indicatif saisi à la main, affiché seulement pour « Autre ». */
  dial?: UseFormRegisterReturn;
  error?: string;
  dialError?: string;
  /** Texte d'aide sous le champ ; masqué quand une erreur s'affiche. */
  showHelp?: boolean;
  className?: string;
}

/** Téléphone (WhatsApp de préférence) avec indicatif fixe suivant le pays. */
export function PhoneField({ id, pays, telephone, dial, error, dialError, showHelp = true, className }: PhoneFieldProps) {
  const country = countryByCode(pays);
  const isOther = !country?.dial;
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const message = dialError ?? error;
  const describedBy = [message ? errorId : null, showHelp ? helpId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className={className}>
      <label htmlFor={id} className={LABEL_CLASS}>
        Numéro de téléphone{" "}
        <span className="whitespace-nowrap font-normal text-muted-foreground">
          (WhatsApp de préférence)
          <Icon i="message-circle" size={14} className="ml-1 inline-block align-[-2px] text-[#25D366]" />
        </span>
      </label>
      <div className="flex gap-2">
        {isOther && dial ? (
          <input
            {...dial}
            type="tel"
            inputMode="tel"
            placeholder="+225"
            aria-label="Indicatif du pays"
            aria-invalid={dialError ? true : undefined}
            aria-describedby={dialError ? errorId : undefined}
            className={`${FIELD_CLASS} w-24 flex-shrink-0 px-3 text-center`}
          />
        ) : (
          <span
            className="flex flex-shrink-0 select-none items-center gap-1.5 rounded-2xl border border-border bg-input px-3 text-sm font-medium text-foreground"
            aria-hidden="true"
          >
            <span>{country?.flag}</span>
            <span className="tabular-nums">{country?.dial}</span>
          </span>
        )}
        <input
          id={id}
          {...telephone}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="07 12 34 56"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`${FIELD_CLASS} min-w-0 flex-1 tabular-nums`}
        />
      </div>
      {message && (
        <p id={errorId} className={ERROR_CLASS}>
          {message}
        </p>
      )}
      {showHelp && (
        <p id={helpId} className="mt-1.5 text-xs leading-snug text-muted-foreground">
          {PHONE_HELP}
        </p>
      )}
    </div>
  );
}
