# Office Environment Sender

## Overview
This Pico W device monitors temperature, humidity, and light levels using I2C sensors and an analog light sensor. It advertises itself via Bluetooth Low Energy (BLE) and securely pairs with a central controller to transmit environmental data.

## Hardware Requirements
- Raspberry Pi Pico W
- Temperature/Humidity Sensor (SHT30/AHT20) connected via I2C:
  - SDA: GP4
  - SCL: GP5
- Light Sensor (analog) connected to GP27

## How It Works

### 1. Initialization Process
- Generates unique device ID from Pico's flash memory
- Initializes I2C bus at 100kHz for temperature/humidity sensor
- Configures ADC for light sensor on GP27
- Sets up Bluetooth stack with BTstack library

### 2. BLE Advertising
- Device advertises itself with custom service UUID
- Broadcasts availability to nearby BLE central devices
- Uses fixed passkey (123456) for pairing security
- Implements Secure Connections with bonding for persistent pairing

### 3. Pairing Process
- Waits for central controller to initiate connection
- Displays 6-digit PIN (123456) for authentication
- On successful pairing:
  - Generates unique token based on device ID
  - Stores connection handle for data transmission
  - Sets `paired` flag to enable data sending

### 4. Sensor Reading
**Temperature & Humidity (SHT30):**
- Sends measurement command (0x2C, 0x06) via I2C
- Waits 15ms for sensor conversion
- Reads 6 bytes: [temp_msb, temp_lsb, crc, hum_msb, hum_lsb, crc]
- Converts raw values using formula:
  - Temperature: -45°C + 175 × (raw / 65535)
  - Humidity: 100 × (raw / 65535)

**Light Level (Analog):**
- Reads from ADC channel 1 (GP27)
- Converts 12-bit value (0-4095) to percentage (0-100%)

### 5. Data Transmission
- Constructs JSON payload with sensor readings and authentication token
- Sends data every 5 seconds via BLE notification
- JSON format:
```json
{
  "id": "AABBCC",
  "temp": 23.50,
  "hum": 45.20,
  "light": 78.5,
  "time": 1234567890,
  "token": "TOKEN_AABBCC"
}
```

### 6. Connection Management
- Monitors connection status
- On disconnect: re-enables advertising
- On reconnect: resumes data transmission

## Key Functions

### `initialize()`
Sets up hardware peripherals (I2C, ADC) and displays device ID for identification.

### `initializeBluetooth()`
Configures BTstack with:
- L2CAP layer for BLE communication
- Security Manager (SM) with secure connection requirements
- GATT server for characteristic notifications
- Advertisement parameters and data

### `packet_handler()`
Static callback handling all BLE events:
- **HCI_EVENT_DISCONNECTION_COMPLETE**: Restarts advertising
- **SM_EVENT_JUST_WORKS_REQUEST**: Auto-confirms pairing
- **SM_EVENT_PASSKEY_DISPLAY_NUMBER**: Shows PIN to user
- **SM_EVENT_PAIRING_COMPLETE**: Generates token on success

### `readSensorData()`
Polls all sensors and packages data into structured format with timestamp and device ID.

### `sendViaBluetooth()`
Formats sensor data as JSON and transmits via BLE GATT notification to paired central controller.

## Security Features
- Unique device ID prevents spoofing
- Secure Connection (LE Secure Connections) with ECDH key exchange
- Bonding stores pairing info for automatic reconnection
- Token-based authentication in every data packet
- Fixed PIN prevents unauthorized pairing

## Building
Requires BTstack library and GATT profile. Add to CMakeLists.txt:
```cmake
pico_btstack_make_gatt_header(profile_data "${CMAKE_CURRENT_LIST_DIR}/sensor_service.gatt")
target_link_libraries(Office_environment_sender
    pico_stdlib
    pico_cyw43_arch_lwip_threadsafe_background
    pico_btstack_ble
    pico_btstack_cyw43
    hardware_i2c
    hardware_adc
)
```

## Troubleshooting
- **No sensor readings**: Check I2C connections and sensor address (0x44 for SHT30)
- **Pairing fails**: Ensure PIN matches on central controller
- **Connection drops**: Check power supply stability and BLE range
- **Light readings incorrect**: Verify GP27 is configured as ADC input