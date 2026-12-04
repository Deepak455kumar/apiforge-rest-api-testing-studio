import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'

export function Button({ icon: Icon, children, className = '', variant = '', ...props }) {
  return <button type="button" className={'button ' + variant + ' ' + className} {...props}>
    {Icon && <Icon aria-hidden="true" />}{children}
  </button>
}

export function IconButton({ label, icon, ...props }) {
  return <Button icon={icon} className="icon-button" aria-label={label} title={label} {...props} />
}

export function Tabs({ items, value, onChange, label, prefix }) {
  return <div className="tabs" role="tablist" aria-label={label}>
    {items.map(({ id, label }, index) => <button key={id} type="button" id={prefix + '-' + id}
      aria-controls={prefix + '-panel'} role="tab" aria-selected={value === id} tabIndex={value === id ? 0 : -1}
      onClick={() => onChange(id)} onKeyDown={event => {
        const offsets = { ArrowLeft: -1, ArrowRight: 1, Home: -index, End: items.length - 1 - index }
        if (!Object.hasOwn(offsets, event.key)) return
        event.preventDefault()
        const next = items[(index + offsets[event.key] + items.length) % items.length].id
        onChange(next)
        document.getElementById(prefix + '-' + next)?.focus()
      }}>{label}</button>)}
  </div>
}

export function Dialog({ title, children, onClose, wide = false }) {
  const ref = useRef(null)
  const titleId = useId()
  useLayoutEffect(() => {
    const element = ref.current
    element.showModal()
    return () => { if (element.open) element.close() }
  }, [])
  return <dialog ref={ref} aria-labelledby={titleId} className={'dialog ' + (wide ? 'wide' : '')}
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <div className="dialog-inner">
      <div className="dialog-heading"><h2 id={titleId}>{title}</h2><IconButton icon={X} label="Close dialog" onClick={onClose} /></div>
      {children}
    </div>
  </dialog>
}

export function Empty({ icon: Icon, title, children, className = '' }) {
  return <div className={'empty-state ' + className}>
    {Icon && <div className="empty-icon"><Icon aria-hidden="true" /></div>}
    <strong>{title}</strong>
    {children && <p>{children}</p>}
  </div>
}

export function MethodBadge({ method }) {
  return <span className={'method-badge method-' + method.toLowerCase()}>{method}</span>
}

export function useMenu() {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const outside = event => {
      if (!ref.current?.contains(event.target)) setOpen(false)
    }
    const escape = event => {
      if (event.key === 'Escape') {
        setOpen(false)
        ref.current?.querySelector('button')?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return { open, setOpen, ref }
}

export function Menu({ label, icon: Icon, children, compact = false, align = 'right' }) {
  const { open, setOpen, ref } = useMenu()
  const id = useId()
  const props = { 'aria-expanded': open, 'aria-controls': open ? id : undefined, onClick: () => setOpen(!open) }
  return <div ref={ref} className="menu-anchor">
    {compact ? <IconButton icon={Icon} label={label} {...props} /> : <Button icon={Icon} {...props}>{label}</Button>}
    {open && <div id={id} className={'menu-popover menu-' + align} onClick={event => {
      if (event.target.closest('button')) setOpen(false)
    }}>{children}</div>}
  </div>
}
