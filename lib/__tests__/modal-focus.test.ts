import { expect, it, vi } from 'vitest'
import { registerModal } from '@/lib/modal-focus'

it('restores interaction when a dialog reopens during its exit animation', () => {
  const trigger = document.createElement('button')
  const layer = document.createElement('div')
  layer.dataset.modalLayer = ''
  const dialog = document.createElement('div')
  const cancel = document.createElement('button')
  dialog.append(cancel)
  layer.append(dialog)
  document.body.append(trigger, layer)
  trigger.focus()
  const options = { onClose: vi.fn() }
  let modal = registerModal(dialog, () => options)
  try {
    expect(cancel).toHaveFocus()
    // Motion makes the layer inert before the modal's close effect runs.
    layer.setAttribute('inert', '')
    modal.close()
    // Reentry cancels the animation and reuses the same DOM nodes.
    layer.removeAttribute('inert')
    modal = registerModal(dialog, () => options)
    expect(cancel).toHaveFocus()
    expect(layer).not.toHaveAttribute('inert')
    expect(layer).not.toHaveAttribute('aria-hidden')
    expect(trigger).toHaveAttribute('inert')
  } finally {
    layer.remove()
    modal.close()
    trigger.remove()
  }
})
