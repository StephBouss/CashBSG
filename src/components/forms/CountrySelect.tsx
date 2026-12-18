import { forwardRef, type SelectHTMLAttributes } from "react";
import { orderedCountries } from "@/lib/profileIdentity";
import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS } from "@/components/forms/fieldStyles";
import { Icon } from "@/components/ui/Icon";

const CEMAC_COUNT = 6;

interface CountrySelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  id: string;
  label?: string;
  error?: string;
}

/** Liste des pays avec drapeaux : zone CEMAC en tête, puis alphabétique, « Autre » en dernier. */
export const CountrySelect = forwardRef<HTMLSelectElement, CountrySelectProps>(
  ({ id, label = "Pays", error, className, ...props }, ref) => {
    const countries = orderedCountries();
    const cemac = countries.slice(0, CEMAC_COUNT);
    const others = countries.slice(CEMAC_COUNT);
    const errorId = `${id}-error`;

    return (
      <div className={className}>
        <label htmlFor={id} className={LABEL_CLASS}>
          {label}
        </label>
        <div className="relative">
          <select
            id={id}
            ref={ref}
            autoComplete="country"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className={`${FIELD_CLASS} appearance-none pr-10`}
            {...props}
          >
            <optgroup label="Zone CEMAC">
              {cemac.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Autres pays">
              {others.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.label}
                </option>
              ))}
            </optgroup>
          </select>
          <Icon
            i="chevron-down"
            size={16}
            className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
        </div>
        {error && (
          <p id={errorId} className={ERROR_CLASS}>
            {error}
          </p>
        )}
      </div>
    );
  }
);

CountrySelect.displayName = "CountrySelect";
