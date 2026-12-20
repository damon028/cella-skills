import {
  type CardProps,
  resolveStylePaletteColor,
  ScrollArea,
  useStyleTranslation
} from '@cella/style-sdk'
import type React from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'

interface StickyNoteVm {
  readonly text: string
  readonly fontSize: number
  readonly lineHeight: number
  readonly textAlign: 'left' | 'center' | 'right'
  readonly verticalAlign: 'top' | 'middle' | 'bottom'
  readonly isEmpty: boolean
  readonly lineCount: number
}

interface StickyNoteCommands {
  readonly setText?: (input: { readonly text: string }) => unknown
  readonly updateTypography?: (input: {
    readonly fontSize?: number
    readonly textAlign?: 'left' | 'center' | 'right'
    readonly verticalAlign?: 'top' | 'middle' | 'bottom'
  }) => unknown
}

interface StarterStyleProps {
  readonly dashedBorder?: boolean
}

interface SanitizedInputEvent {
  readonly value?: string
  readonly isComposing?: boolean
  readonly key?: string
  readonly keyCode?: number
  readonly metaKey?: boolean
  readonly ctrlKey?: boolean
  readonly altKey?: boolean
  readonly shiftKey?: boolean
  readonly target?: { readonly value?: string }
  readonly nativeEvent?: { readonly isComposing?: boolean; readonly keyCode?: number }
  readonly preventDefault?: () => void
  readonly stopPropagation?: () => void
}

const DEFAULT_PAPER_SLOT = '3' as const
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/

function parseHexLuminance(hex: string): number | null {
  if (!HEX_COLOR_RE.test(hex)) return null
  const d = hex.slice(1)
  const r = Number.parseInt(d.length <= 4 ? d[0] + d[0] : d.slice(0, 2), 16) / 255
  const g = Number.parseInt(d.length <= 4 ? d[1] + d[1] : d.slice(2, 4), 16) / 255
  const b = Number.parseInt(d.length <= 4 ? d[2] + d[2] : d.slice(4, 6), 16) / 255
  const lin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

function resolvePaperColors(styleTint: string | undefined) {
  const defaultPaper = resolveStylePaletteColor(DEFAULT_PAPER_SLOT, 'fill')
  const effectiveTint = styleTint ?? DEFAULT_PAPER_SLOT
  const paper = resolveStylePaletteColor(effectiveTint, 'fill', defaultPaper)
  const lum = parseHexLuminance(effectiveTint)
  const isDarkPaper = lum !== null && lum < 0.42
  return isDarkPaper
    ? {
        paper,
        ink: 'color-mix(in oklab, var(--sp-paper) 14%, #f8f7f4)',
        placeholder: 'color-mix(in oklab, var(--sp-paper) 45%, #f8f7f4)'
      }
    : {
        paper,
        ink: 'color-mix(in oklab, var(--sp-paper) 18%, #181715)',
        placeholder: 'color-mix(in oklab, var(--sp-paper) 54%, #181715)'
      }
}

function readEventText(e: SanitizedInputEvent): string {
  if (typeof e?.value === 'string') return e.value
  if (typeof e?.target?.value === 'string') return e.target.value
  return ''
}

export function Card(
  props: CardProps<StickyNoteVm, StickyNoteCommands, StarterStyleProps>
): React.JSX.Element {
  const {
    vm,
    selected,
    dragging,
    styleTint,
    styleProps,
    isEditing = false,
    onRequestExitEdit,
    registerEditFlush
  } = props

  const { t } = useStyleTranslation()
  const [draft, setDraft] = useState<string>(vm.text)
  const draftRef = useRef<string>(vm.text)
  const composingRef = useRef<boolean>(false)
  const latestPropsRef = useRef(props)
  latestPropsRef.current = props

  const commitText = useCallback((nextText: string): void => {
    if (nextText === latestPropsRef.current.vm.text) return
    latestPropsRef.current.commands.setText?.({ text: nextText })
  }, [])

  useEffect(() => {
    if (!isEditing || (!composingRef.current && draftRef.current !== vm.text)) {
      draftRef.current = vm.text
      setDraft(vm.text)
      if (!isEditing) composingRef.current = false
    }
  }, [isEditing, vm.text])

  const flushDraft = useCallback((): { readonly isEmptyDraft: boolean } => {
    if (composingRef.current) {
      composingRef.current = false
      const confirmed = latestPropsRef.current.vm.text
      draftRef.current = confirmed
      setDraft(confirmed)
      return { isEmptyDraft: confirmed.trim().length === 0 }
    }
    const text = draftRef.current
    commitText(text)
    return { isEmptyDraft: text.trim().length === 0 }
  }, [commitText])

  useEffect(() => {
    if (!registerEditFlush) return
    if (isEditing) {
      registerEditFlush(flushDraft)
      return () => registerEditFlush(null)
    }
    registerEditFlush(null)
    return undefined
  }, [flushDraft, isEditing, registerEditFlush])

  const handleChange = useCallback(
    (e: unknown) => {
      const ev = e as SanitizedInputEvent
      const nextText = readEventText(ev)
      draftRef.current = nextText
      setDraft(nextText)
      if (composingRef.current || ev.isComposing === true || ev.nativeEvent?.isComposing === true) {
        return
      }
      commitText(nextText)
    },
    [commitText]
  )

  const handleKeyDown = useCallback(
    (e: unknown) => {
      const ev = e as SanitizedInputEvent
      const isComposing =
        composingRef.current ||
        ev.isComposing === true ||
        ev.nativeEvent?.isComposing === true ||
        ev.key === 'Process' ||
        ev.keyCode === 229 ||
        ev.nativeEvent?.keyCode === 229
      if (isComposing) return
      if (ev.key === 'Escape' && !ev.metaKey && !ev.ctrlKey && !ev.altKey && !ev.shiftKey) {
        ev.preventDefault?.()
        ev.stopPropagation?.()
        const { isEmptyDraft } = flushDraft()
        onRequestExitEdit?.({ keepSelected: true, restoreCanvasFocus: true, isEmptyDraft })
      }
    },
    [flushDraft, onRequestExitEdit]
  )

  const handleBlur = useCallback(() => {
    if (!latestPropsRef.current.isEditing) return
    const { isEmptyDraft } = flushDraft()
    onRequestExitEdit?.({ keepSelected: false, restoreCanvasFocus: false, isEmptyDraft })
  }, [flushDraft, onRequestExitEdit])

  const colors = resolvePaperColors(styleTint)
  const rootStyle = {
    '--sp-paper': colors.paper,
    '--sp-ink': colors.ink,
    '--sp-placeholder': colors.placeholder
  } as React.CSSProperties

  const textStyle: React.CSSProperties = {
    fontSize: `${vm.fontSize}px`,
    lineHeight: vm.lineHeight
  }

  return (
    <section
      aria-label={t('aria.card')}
      className="sp-root"
      data-dashed={styleProps.dashedBorder ? 'true' : 'false'}
      data-dragging={dragging ? 'true' : undefined}
      data-editing={isEditing ? 'true' : 'false'}
      data-selected={selected ? 'true' : 'false'}
      style={rootStyle}
    >
      <div className="sp-paper">
        {isEditing ? (
          <ScrollArea className="sp-scroll" orientation="vertical">
            <div className="sp-align" data-valign={vm.verticalAlign}>
              <textarea
                aria-label={t('aria.editor')}
                canvasGesture="both"
                className="sp-editor"
                data-align={vm.textAlign}
                onBlur={handleBlur}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
                placeholder={t('placeholder.body')}
                style={textStyle}
                value={draft}
              />
            </div>
          </ScrollArea>
        ) : (
          <div className="sp-viewport">
            <div className="sp-align" data-valign={vm.verticalAlign}>
              <div className="sp-display" data-align={vm.textAlign} style={textStyle}>
                {vm.text}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
