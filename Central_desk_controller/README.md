# Central Desk Controller

## Overview
This Pico W acts as the central hub that connects to multiple peripheral devices (environment sensors and smart desks) via Bluetooth Low Energy (BLE) and forwards their data to a web application over WiFi. It manages device registration, authentication, and data routing.

## Hardware Requirements
- Raspberry Pi Pico W with WiFi/BLE capability

## How It Works

### 1. Initialization Sequence
- Initializes stdio for debugging output
- Sets up CYW43 wireless chip for dual WiFi/BLE mode
- Enables station mode for WiFi client connectivity
- Initializes BTstack for BLE central operations

### 2. WiFi Connection
- Connects to configured WiFi network using WPA2-PSK authentication
- Obtains IP address via DHCP
- Maintains connection for HTTP communication with web server
- Timeout: 30 seconds for initial connection

### 3. Bluetooth Central Mode
**Initialization:**
- Configures as BLE central (scanner/master)
- Sets I/O capability to keyboard-only for secure pairing
- Requires Secure Connection + Bonding for all devices
- Registers packet handlers for BLE events

**Scanning:**
- Actively scans for advertising BLE devices
- Scan interval: 30ms (0x0030 in 0.625ms units)
- Scan window: 30ms (continuous scanning)
- Reports found devices with their MAC addresses

### 4. Device Registration Process
When a new device is discovered:
1. **Advertisement Analysis**: Checks device type from advertisement data
2. **Connection Initiation**: Sends connection request to device
3. **Pairing**: Exchanges PIN and performs secure pairing
4. **Token Exchange**: Receives and stores device authentication token
5. **Registration**: Adds device to `registered_devices` vector with:
   - 6-byte device ID (MAC address)
   - 32-byte authentication token
   - Device type ("sensor" or "desk")
   - Active status flag
   - Connection handle for communication

### 5. Data Reception & Forwarding

**Bluetooth Reception:**
- Listens for GATT notifications from paired devices
- Parses JSON payload containing sensor data
- Verifies device token against registered list
- Updates `last_seen` timestamp for device health monitoring

**HTTP Forwarding:**
- Creates HTTP POST request with JSON body
- Adds authentication via Bearer token in Authorization header
- Connects to web server via TCP
- Sends request and closes connection
- Format:
```http
POST /api/data HTTP/1.1
Host: 192.168.1.100
Content-Type: application/json
Authorization: Bearer your_secure_api_key_here
Content-Length: 123

{sensor data JSON}
```

### 6. Device Health Monitoring
- Tracks `last_seen` timestamp for each device
- Timeout: 60 seconds (60000ms)
- Marks inactive devices but keeps them registered
- Automatic reconnection when device returns
- Visual indicator: LED blinks every 5 seconds when running

## Key Functions

### `initialize()`
Boots the CYW43 wireless chip and prepares system for WiFi and Bluetooth operations.

### `connectToWiFi()`
Establishes WiFi connection with credentials from defines. Blocks until connected or timeout (30s).

### `initializeBluetooth()`
Sets up BLE central mode with security manager and configures scan parameters for device discovery.

### `packet_handler()`
Static callback processing BLE events:
- **GAP_EVENT_ADVERTISING_REPORT**: New device discovered, logs MAC address
- **HCI_SUBEVENT_LE_CONNECTION_COMPLETE**: Connection established, stores handle
- **HCI_EVENT_DISCONNECTION_COMPLETE**: Device disconnected, marks inactive

### `startScanning()`
Begins active BLE scanning for peripheral devices broadcasting environmental sensor services.

### `registerDevice()`
Adds new device to internal registry with ID, token, type, and connection info. Prevents duplicate registrations.

### `forwardToWebApp()`
Creates TCP connection to web server and sends HTTP POST with device data and API authentication.

### `handleIncomingData()`
Processes incoming JSON from BLE devices, verifies authenticity, and routes to web application.

### `listDevices()`
Debug function that prints all registered devices with their status (active/inactive) and identifiers.

### `tcp_client_connected()` / `tcp_client_sent()`
Static callbacks for lwIP TCP stack managing connection lifecycle and data transmission confirmation.

## Security Architecture

**Device Authentication:**
- Each device generates unique token during pairing
- Token included in every data transmission
- Central verifies token against registry before forwarding

**Bluetooth Security:**
- LE Secure Connections with ECDH key exchange
- Bonding stores long-term keys for reconnection
- PIN-based pairing prevents unauthorized devices

**WiFi Security:**
- WPA2-PSK encryption for network traffic
- API key authentication for web server communication
- HTTPS recommended for production (requires TLS library)

**Data Integrity:**
- Device timeout detection prevents stale data
- Connection handle validation ensures messages from correct source
- Timestamp validation possible via `last_seen` comparison

## Configuration
Edit these defines before building:
```cpp
#define WIFI_SSID "YourWiFiSSID"
#define WIFI_PASSWORD "YourWiFiPassword"
#define WEBAPP_HOST "192.168.1.100"
#define WEBAPP_PORT 8080
#define API_KEY "your_secure_api_key_here"
```

## Building
Requires BTstack and lwIP libraries. Add to CMakeLists.txt:
```cmake
target_link_libraries(Central_desk_controller
    pico_stdlib
    pico_cyw43_arch_lwip_threadsafe_background
    pico_btstack_ble
    pico_btstack_cyw43
)
```

## Operation Flow
1. **Startup**: Initialize hardware → Connect WiFi → Start BLE scanning
2. **Discovery**: Scan for devices → Log discovered peripherals
3. **Pairing**: User-initiated connection → PIN exchange → Token storage
4. **Runtime**: Receive BLE data → Verify token → Forward to web → Monitor health
5. **Recovery**: Detect disconnections → Mark inactive → Re-accept on reconnect

## Troubleshooting
- **WiFi won't connect**: Verify SSID/password, check router compatibility
- **No devices found**: Ensure peripherals are advertising, check BLE range
- **Data not forwarding**: Verify web server IP/port, check API key
- **Frequent disconnections**: Check power supply, reduce BLE/WiFi interference
- **Device shows inactive**: Check 60s timeout, verify peripheral is transmitting