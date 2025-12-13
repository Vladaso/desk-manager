# Office Environment Sender

## How to Run

1. **Install VS Code Extension**: Install the "Raspberry Pi Pico" extension in VS Code
2. **Build**: 
   - Use the Pico extension to compile the project (first compile takes a while)
   - If compile doesn't build, run `cmake -G Ninja` in the project folder, then compile again
3. **Upload**:
   - Hold the white BOOTSEL button on your Pico W
   - While holding it, plug in the USB cable
   - Release the button - Pico appears as a drive
   - Copy the `.uf2` file from the `build/` folder to the Pico
   - The Pico will disconnect, reconnect, and start running
4. **Monitor Output**: Install the "Serial Monitor" extension to see debug output (USB stdio is already enabled in CMakeLists.txt)

## What It Does

This Pico W reads temperature, humidity, and light levels from sensors and sends the data to your web server over WiFi every 5 seconds.

## Hardware Setup

- **Pico W** (needs WiFi)
- **SHTC3 sensor** on I2C:
  - SDA → GP4
  - SCL → GP5
- **Light sensor** (analog) → GP27

## Configuration

Edit these in the code before building:
```cpp
#define WIFI_SSID "your_wifi_name"
#define WIFI_PASSWORD "your_wifi_password"
#define WEBAPP_HOST "192.168.1.100"  // Your server IP
#define WEBAPP_PORT 5000
#define API_KEY "your_api_key"
```

## How It Works

1. Connects to WiFi
2. Reads sensors every 5 seconds:
   - **Temperature & Humidity** from SHTC3 via I2C
   - **Light level** from analog sensor on GP27
3. Sends HTTP POST to `/api/sensor-data` with JSON:
```json
{
  "id": "AABBCC",
  "temp": 23.5,
  "hum": 45.2,
  "light": 78.5,
  "time": 1234567890
}
```

## Troubleshooting

- **No sensor readings**: Check I2C wiring and sensor address (0x70 for SHTC3)
- **WiFi won't connect**: Double-check SSID/password
- **Data not sending**: Verify server IP and that it's reachable on your network