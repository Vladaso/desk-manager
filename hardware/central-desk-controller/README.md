# Button Controller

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

This Pico W connects to WiFi and waits for you to press a button on GP10. When pressed, it sends an HTTP request to your web server.

## Hardware Setup

- **Pico W** (needs WiFi)
- **Button** connected to GP10 (active low with internal pull-up)
  - One side to GP10, other side to GND
  - The built-in LED lights up when button is pressed

## Configuration

Edit these in the code before building:
```cpp
#define WIFI_SSID "your_wifi_name"
#define WIFI_PASSWORD "your_wifi_password"
#define WEBAPP_HOST "your_server_ip"  // Your server IP
#define WEBAPP_PORT 5000
#define API_KEY "your_api_key"
#define BUTTON_PIN 10
```

## How It Works

1. Connects to WiFi
2. Monitors button on GP10 (checks every 50ms for debounce)
3. When button is pressed, sends HTTP POST to `/api/button`:
```json
{
  "button": "pressed",
  "time": 1234567890
}
```
4. LED lights up while button is held

## Troubleshooting

- **WiFi won't connect**: Check SSID/password
- **Button doesn't work**: Verify wiring (GP10 to button to GND)
- **Request not sending**: Make sure server IP is correct and reachable
