import { ChevronDown } from "lucide-react";

type Option = { value: string; label: string };
export function Select({ value, options, onChange, label, disabled }: {
  value: string;
  options: readonly Option[];
  onChange: (value: string) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <span className="select-control">
      <select className="select-trigger" aria-label={label} value={value} disabled={disabled}
        onChange={event => onChange(event.target.value)}>
        {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <ChevronDown size={16} aria-hidden="true" />
    </span>
  );
}
