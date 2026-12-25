import { useId, type ReactNode } from 'react'

interface SliderProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  /** The value in words, shown and read aloud. */
  reading: string
  onChange: (value: number) => void
}

export const Slider = ({ label, value, min, max, step = 1, reading, onChange }: SliderProps) => {
  const id = useId()
  return (
    <div className="slider">
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id}>{reading}</output>
      <input
        id={id} type="range" value={value} min={min} max={max} step={step} aria-valuetext={reading}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </div>
  )
}

interface ChoiceProps<T extends string | number | boolean> {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}

export const Choice = <T extends string | number | boolean>({ label, value, options, onChange }: ChoiceProps<T>) => {
  const name = useId()
  return (
    <fieldset className="choice">
      <legend>{label}</legend>
      {options.map((option) => (
        <label key={String(option.value)}>
          <input type="radio" name={name} checked={option.value === value} onChange={() => onChange(option.value)} />
          <span>{option.label}</span>
        </label>
      ))}
    </fieldset>
  )
}

interface PickProps {
  label: string
  value: string
  options: string[]
  onChange: (value: string) => void
}

export const Pick = ({ label, value, options, onChange }: PickProps) => {
  const id = useId()
  return (
    <div className="pick">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => <option key={option}>{option}</option>)}
      </select>
    </div>
  )
}

export const Action = ({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) => (
  <button type="button" className="action" onClick={onClick} disabled={disabled}>{children}</button>
)

/** What the reader's choice just did, announced to screen readers. */
export const Result = ({ children }: { children: ReactNode }) => <p className="result" role="status">{children}</p>
