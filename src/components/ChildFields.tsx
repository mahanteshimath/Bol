import type { Child } from '../lib/api';
import { LANGUAGES, type Language } from '../lib/grid';

const languageOptions = Object.entries(LANGUAGES) as [Language, string][];
const field = 'mt-1 block min-h-12 w-full rounded-xl border border-slate-300 px-3 text-lg';

/** Name, age and languages, for adding a child and for editing one (read them with childInput). */
export function ChildFields({ child }: { child?: Child }) {
  return (
    <>
      <label className="block font-medium">
        Child&apos;s first name
        <input
          name="name"
          required
          maxLength={40}
          pattern=".*\S.*"
          defaultValue={child?.name}
          className={field}
        />
      </label>
      <label className="block font-medium">
        Age (optional)
        <input
          name="age"
          type="number"
          min={1}
          max={18}
          inputMode="numeric"
          defaultValue={child?.age ?? undefined}
          className={field}
        />
      </label>
      <label className="block font-medium">
        Home language
        <select
          name="primaryLanguage"
          defaultValue={child?.primaryLanguage ?? 'kn'}
          className={field}
        >
          {languageOptions.map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="block font-medium">
        Second language (optional)
        <select name="secondLanguage" defaultValue={child?.secondLanguage ?? ''} className={field}>
          <option value="">None</option>
          {languageOptions.map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
