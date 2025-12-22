import type { DeskCommandResult, DeskSnapshotResponse } from '../desks/types'

const API_VERSION = 'v2'

export class WiFi2BleRequestError extends Error {
  constructor(
    public readonly status: number,
    public readonly statusText: string,
    public readonly bodyText: string
  ) {
    super(`WiFi2BLE request failed (${status} ${statusText}) ${bodyText}`)
    this.name = 'WiFi2BleRequestError'
  }
}
export class WiFi2BleClient {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly fetchImpl: typeof fetch = fetch
  ) {
    if (!baseUrl) {
      throw new Error('WiFi2BLE base URL is required')
    }
    if (!apiKey) {
      throw new Error('WiFi2BLE API key is required')
    }
  }

  private buildUrl(resource: string) {
    const normalizedBase = this.baseUrl.replace(/\/+$/, '')
    const normalizedResource = resource.replace(/^\/+/, '')
    return `${normalizedBase}/api/${API_VERSION}/${this.apiKey}/${normalizedResource}`
  }

  private async request<T>(
    resource: string,
    init?: RequestInit,
    options?: { allowNotFound?: boolean }
  ): Promise<T> {
    const response = await this.fetchImpl(this.buildUrl(resource), {
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      ...init,
    })

    if (!response.ok) {
      if (response.status === 404 && options?.allowNotFound) {
        return null as T
      }
      const bodyText = await response.text().catch(() => '')
      throw new WiFi2BleRequestError(response.status, response.statusText, bodyText)
    }

    return (await response.json()) as T
  }

  async listDeskIds(): Promise<string[]> {
    return this.request<string[]>('desks')
  }

  async getDeskSnapshot(deskId: string): Promise<DeskSnapshotResponse | null> {
    return this.request<DeskSnapshotResponse>(`desks/${deskId}`, undefined, {
      allowNotFound: true,
    })
  }

  async updateDeskState(
    deskId: string,
    payload: { position_mm: number }
  ): Promise<DeskCommandResult> {
    const response = await this.request<Record<string, unknown>>(`desks/${deskId}/state`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })

    return {
      accepted: true,
      targetPositionMm: Number(response.position_mm ?? response.positionMm ?? payload.position_mm),
      raw: response,
    }
  }
}
