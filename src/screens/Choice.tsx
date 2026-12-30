interface Props<T extends string> {
  label: string;
  options: { id: T; name: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** A row of buttons where one is always picked. */
export function Choice<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <div className="field" role="group" aria-label={label}>
      <span className="field-name">{label}</span>
      <div className="choice">
        {options.map((option) => (
          <button key={option.id} type="button" aria-pressed={option.id === value} onClick={() => onChange(option.id)}>
            {option.name}
          </button>
        ))}
      </div>
    </div>
  );
}
