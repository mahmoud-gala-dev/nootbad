import React from 'react'

// One checkbox for the whole app.
//
// The native input stays in the DOM, so labels, screen readers and the keyboard
// keep working exactly as before; it is only made transparent. The visible box
// and the label row carry the look, and the whole row is the hit target.
export default function Checkbox({
  checked,
  onChange,
  label,
  disabled = false,
  id,
  ariaLabel,
  className = '',
  labelClassName = '',
}) {
  const auto = React.useId()
  const inputId = id || auto
  const cls = 'cb' + (checked ? ' is-on' : '') + (disabled ? ' is-off' : '') + (className ? ' ' + className : '')
  return (
    <label className={cls} htmlFor={inputId}>
      <input
        id={inputId}
        className="cb-input"
        type="checkbox"
        checked={!!checked}
        disabled={disabled}
        aria-label={ariaLabel || undefined}
        onChange={(e) => { if (onChange) onChange(e.target.checked, e) }}
      />
      <span className="cb-box" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="13" height="13" focusable="false">
          <path d="M3 8.4l3.1 3.1L13 4.9" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      {label != null && <span className={'cb-label' + (labelClassName ? ' ' + labelClassName : '')}>{label}</span>}
    </label>
  )
}
