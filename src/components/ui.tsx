import type { ButtonHTMLAttributes, ReactNode } from 'react'

import { haptic } from '../lib/haptics'
import { Icon, type IconName } from './Icon'
import './ui.css'

/* --- Card ---------------------------------------------------------------- */

interface CardProps {
  children: ReactNode
  /** Removes the inner padding for edge-to-edge content such as lists. */
  flush?: boolean
  className?: string
  tone?: string
}

export function Card({ children, flush, className = '', tone }: CardProps) {
  return (
    <section
      className={`card ${flush ? 'card--flush' : ''} ${className}`.trim()}
      data-tone={tone}
    >
      {children}
    </section>
  )
}

export function CardHeader({
  title,
  hint,
  icon,
  action,
}: {
  title: string
  hint?: string
  icon?: IconName
  action?: ReactNode
}) {
  return (
    <header className="card__header">
      {icon ? (
        <span className="card__icon" aria-hidden="true">
          <Icon name={icon} size={17} />
        </span>
      ) : null}
      <div className="grow">
        <h3 className="card__title">{title}</h3>
        {hint ? <p className="card__hint">{hint}</p> : null}
      </div>
      {action}
    </header>
  )
}

/* --- Button -------------------------------------------------------------- */

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'md' | 'lg'
  icon?: IconName
  /** Places the icon after the label — for "continue"-style affordances. */
  iconAfter?: IconName
  block?: boolean
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  iconAfter,
  block,
  children,
  className = '',
  onClick,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      className={`btn btn--${variant} btn--${size} ${block ? 'btn--block' : ''} ${className}`.trim()}
      onClick={(event) => {
        haptic('select')
        onClick?.(event)
      }}
      {...rest}
    >
      {icon ? <Icon name={icon} size={size === 'lg' ? 19 : 17} /> : null}
      {children ? <span>{children}</span> : null}
      {iconAfter ? <Icon name={iconAfter} size={size === 'lg' ? 19 : 17} /> : null}
    </button>
  )
}

/* --- Badge --------------------------------------------------------------- */

export function Badge({
  children,
  tone,
  icon,
}: {
  children: ReactNode
  tone?: string
  icon?: IconName
}) {
  return (
    <span className="badge" data-tone={tone}>
      {icon ? <Icon name={icon} size={13} /> : null}
      {children}
    </span>
  )
}

/* --- Text field ---------------------------------------------------------- */

export function Field({
  label,
  value,
  onChange,
  placeholder,
  icon,
  hint,
  inputMode,
  autoComplete,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  icon?: IconName
  hint?: string
  inputMode?: 'text' | 'numeric' | 'decimal'
  autoComplete?: string
}) {
  const id = `field-${label.toLowerCase().replace(/[^a-z]+/g, '-')}`
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
        {hint ? <span className="field__optional">{hint}</span> : null}
      </label>
      <div className="field__box">
        {icon ? <Icon name={icon} size={17} className="field__icon" /> : null}
        <input
          id={id}
          className="field__input"
          value={value}
          placeholder={placeholder}
          inputMode={inputMode}
          autoComplete={autoComplete}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    </div>
  )
}

/* --- Segmented control --------------------------------------------------- */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string; icon?: IconName }[]
  value: T
  onChange: (value: T) => void
  label: string
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          className="segmented__item"
          data-active={option.value === value}
          onClick={() => {
            haptic('tick')
            onChange(option.value)
          }}
        >
          {option.icon ? <Icon name={option.icon} size={15} /> : null}
          <span>{option.label}</span>
        </button>
      ))}
    </div>
  )
}

/* --- Switch -------------------------------------------------------------- */

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="switch"
      data-on={checked}
      onClick={() => {
        haptic('tick')
        onChange(!checked)
      }}
    >
      <span className="switch__knob" />
    </button>
  )
}

/* --- Row ----------------------------------------------------------------- */

export function ListRow({
  title,
  subtitle,
  icon,
  trailing,
  onClick,
  href,
  tone,
}: {
  title: ReactNode
  subtitle?: ReactNode
  icon?: IconName
  trailing?: ReactNode
  onClick?: () => void
  href?: string
  tone?: string
}) {
  const body = (
    <>
      {icon ? (
        <span className="listrow__icon" data-tone={tone}>
          <Icon name={icon} size={17} />
        </span>
      ) : null}
      <span className="grow listrow__body">
        <span className="listrow__title">{title}</span>
        {subtitle ? <span className="listrow__subtitle">{subtitle}</span> : null}
      </span>
      {trailing ?? null}
    </>
  )

  if (href) {
    return (
      <a
        className="listrow"
        href={href}
        target="_blank"
        rel="noreferrer noopener"
        onClick={() => haptic('select')}
      >
        {body}
      </a>
    )
  }

  if (onClick) {
    return (
      <button
        type="button"
        className="listrow"
        onClick={() => {
          haptic('select')
          onClick()
        }}
      >
        {body}
      </button>
    )
  }

  return <div className="listrow listrow--static">{body}</div>
}

/* --- Empty state --------------------------------------------------------- */

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: IconName
  title: string
  body: string
  action?: ReactNode
}) {
  return (
    <div className="empty">
      <span className="empty__icon">
        <Icon name={icon} size={26} />
      </span>
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  )
}
