import axios from 'axios'
import type { AxiosInstance, AxiosRequestConfig } from 'axios'
import type {
  Desk,
  DeskConfig,
  DeskState,
  DeskUsage,
  DeskLastErrorsItem,
  PutApiKeyDesksDeskIdCategoryBody,
} from './wifi2ble-box-simulator'

export interface Wifi2BleClientConfig {
  baseURL: string
  apiKey: string
  timeout?: number
}

/**
 * Client for interacting with the WiFi2BLE Box Simulator API
 *
 * @example
 * const client = new Wifi2BleClient({
 *   baseURL: 'https://org-specific-url.com',
 *   apiKey: 'your-api-key'
 * });
 *
 * const desks = await client.getAllDesks();
 * const deskData = await client.getDesk('desk-1');
 */
export class Wifi2BleClient {
  private axiosInstance: AxiosInstance
  private apiKey: string

  constructor(config: Wifi2BleClientConfig) {
    this.apiKey = config.apiKey
    this.axiosInstance = axios.create({
      baseURL: config.baseURL,
      timeout: config.timeout || 10000,
      headers: {
        'Content-Type': 'application/json',
      },
    })
  }

  /**
   * Retrieve a list of all desk IDs available in the system.
   * @summary Get all desks
   */
  async getAllDesks(options?: AxiosRequestConfig): Promise<string[]> {
    const response = await this.axiosInstance.get<string[]>(`/${this.apiKey}/desks`, options)
    return response.data
  }

  /**
   * Retrieve detailed data for a specific desk by its ID.
   * @summary Get specific desk data
   * @param deskId - The ID of the desk
   */
  async getDesk(deskId: string, options?: AxiosRequestConfig): Promise<Desk> {
    const response = await this.axiosInstance.get<Desk>(`/${this.apiKey}/desks/${deskId}`, options)
    return response.data
  }

  /**
   * Retrieve the configuration of a specific desk.
   * @param deskId - The ID of the desk
   */
  async getDeskConfig(deskId: string, options?: AxiosRequestConfig): Promise<DeskConfig> {
    const response = await this.axiosInstance.get<DeskConfig>(
      `/${this.apiKey}/desks/${deskId}/config`,
      options
    )
    return response.data
  }

  /**
   * Retrieve the state of a specific desk.
   * @param deskId - The ID of the desk
   */
  async getDeskState(deskId: string, options?: AxiosRequestConfig): Promise<DeskState> {
    const response = await this.axiosInstance.get<DeskState>(
      `/${this.apiKey}/desks/${deskId}/state`,
      options
    )
    return response.data
  }

  /**
   * Retrieve the usage data of a specific desk.
   * @param deskId - The ID of the desk
   */
  async getDeskUsage(deskId: string, options?: AxiosRequestConfig): Promise<DeskUsage> {
    const response = await this.axiosInstance.get<DeskUsage>(
      `/${this.apiKey}/desks/${deskId}/usage`,
      options
    )
    return response.data
  }

  /**
   * Retrieve the last errors of a specific desk.
   * @param deskId - The ID of the desk
   */
  async getDeskLastErrors(
    deskId: string,
    options?: AxiosRequestConfig
  ): Promise<DeskLastErrorsItem[]> {
    const response = await this.axiosInstance.get<DeskLastErrorsItem[]>(
      `/${this.apiKey}/desks/${deskId}/lastErrors`,
      options
    )
    return response.data
  }

  /**
   * Retrieve a specific category (config, state, usage, or lastErrors) of a desk's data.
   * @param deskId - The ID of the desk
   * @param category - The category to retrieve
   */
  async getDeskCategory(
    deskId: string,
    category: 'config' | 'state' | 'usage' | 'lastErrors',
    options?: AxiosRequestConfig
  ): Promise<DeskConfig | DeskState | DeskUsage | DeskLastErrorsItem[]> {
    const response = await this.axiosInstance.get(
      `/${this.apiKey}/desks/${deskId}/${category}`,
      options
    )
    return response.data
  }

  /**
   * Update the position of a specific desk.
   * @param deskId - The ID of the desk
   * @param position_mm - The new position in millimeters
   */
  async updateDeskPosition(
    deskId: string,
    position_mm: number,
    options?: AxiosRequestConfig
  ): Promise<{ position_mm: number }> {
    const response = await this.axiosInstance.put<{ position_mm: number }>(
      `/${this.apiKey}/desks/${deskId}/state`,
      { position_mm },
      options
    )
    return response.data
  }

  /**
   * Update a specific category of a desk, such as setting a new `position_mm` in the `state` category.
   * @param deskId - The ID of the desk
   * @param category - The category to update (currently only 'state' is supported)
   * @param data - The data to update
   */
  async updateDeskCategory(
    deskId: string,
    category: 'state',
    data: PutApiKeyDesksDeskIdCategoryBody,
    options?: AxiosRequestConfig
  ): Promise<{ position_mm?: number }> {
    const response = await this.axiosInstance.put<{ position_mm?: number }>(
      `/${this.apiKey}/desks/${deskId}/${category}`,
      data,
      options
    )
    return response.data
  }

  /**
   * Update the base URL for the client (useful if the organization URL changes)
   */
  updateBaseURL(baseURL: string): void {
    this.axiosInstance.defaults.baseURL = baseURL
  }

  /**
   * Update the API key for the client
   */
  updateApiKey(apiKey: string): void {
    this.apiKey = apiKey
  }
}
