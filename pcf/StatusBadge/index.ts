import { IInputs, IOutputs } from './generated/ManifestTypes'
import { styleFor } from './statusStyle'

const BASE_CLASS = 'SyncFailureDesk-StatusBadge'

export class StatusBadge implements ComponentFramework.StandardControl<IInputs, IOutputs> {
  private badge: HTMLSpanElement

  public init(
    _context: ComponentFramework.Context<IInputs>,
    _notifyOutputChanged: () => void,
    _state: ComponentFramework.Dictionary,
    container: HTMLDivElement,
  ): void {
    this.badge = document.createElement('span')
    this.badge.setAttribute('role', 'img')
    container.appendChild(this.badge)
  }

  public updateView(context: ComponentFramework.Context<IInputs>): void {
    const status = context.parameters.status
    const value = status.raw
    const label = this.labelFor(status)

    // Assigning className replaces the previous colour class instead of adding to it.
    this.badge.className = BASE_CLASS
    this.badge.textContent = ''
    this.badge.removeAttribute('aria-label')
    this.badge.hidden = !context.mode.isVisible || value === null || value === undefined

    if (this.badge.hidden) return

    const style = styleFor(value)
    if (style) this.badge.classList.add(style)
    this.badge.textContent = label
    const name = status.attributes?.DisplayName
    this.badge.setAttribute('aria-label', name ? `${name}: ${label}` : label)
  }

  public getOutputs(): IOutputs {
    return {}
  }

  public destroy(): void {
    this.badge.remove()
  }

  private labelFor(status: ComponentFramework.PropertyTypes.OptionSetProperty): string {
    if (status.formatted) return status.formatted
    const option = status.attributes?.Options.find((o) => o.Value === status.raw)
    return option?.Label ?? ''
  }
}
