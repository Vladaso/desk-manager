#include <stdio.h>
#include "pico/stdlib.h"
#include "pico/cyw43_arch.h"
#include "lwip/pbuf.h"
#include "lwip/tcp.h"
#include "lwip/dns.h"
#include <string.h>
#include <vector>

#include "btstack.h"

#define WIFI_SSID "YOUR_WIFI_SSID"
#define WIFI_PASSWORD "YOUR_WIFI_PASSWORD"
#define WEBAPP_HOST "127.0.0.1"
#define WEBAPP_PORT 5000
#define API_KEY "example_api_key"

// Match the SERVICE_UUID from your sensor devices
#define SENSOR_SERVICE_UUID 0x12, 0x34, 0x56, 0x78, 0x12, 0x34, 0x56, 0x78, \
                            0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xde, 0xf0

static const uint8_t expected_service_uuid[] = {SENSOR_SERVICE_UUID};

struct Device
{
    uint8_t id[6];
    char token[32];
    char type[16];
    bool active;
    uint32_t last_seen;
    hci_con_handle_t connection_handle;
};

// Forward declaration
class CentralController;

static btstack_packet_callback_registration_t hci_event_callback_registration;
static CentralController *instance = nullptr;

class CentralController
{
private:
    std::vector<Device> registered_devices;
    bool wifi_connected;
    struct tcp_pcb *tcp_client;
    bool scanning;

public:
    CentralController() : wifi_connected(false), tcp_client(nullptr), scanning(false)
    {
        instance = this;
    }

    bool initialize()
    {
        stdio_init_all();

        if (cyw43_arch_init())
        {
            printf("Failed to initialize\n");
            return false;
        }

        cyw43_arch_enable_sta_mode();
        printf("Central Controller initialized\n");

        return true;
    }

    bool connectToWiFi()
    {
        printf("Connecting to WiFi '%s'...\n", WIFI_SSID);

        if (cyw43_arch_wifi_connect_timeout_ms(WIFI_SSID, WIFI_PASSWORD,
                                               CYW43_AUTH_WPA2_AES_PSK, 30000))
        {
            printf("Failed to connect to WiFi\n");
            return false;
        }

        wifi_connected = true;
        printf("Connected to WiFi\n");
        printf("IP Address: %s\n", ip4addr_ntoa(netif_ip4_addr(netif_list)));

        return true;
    }

    bool initializeBluetooth()
    {
        l2cap_init();
        sm_init();

        sm_set_io_capabilities(IO_CAPABILITY_KEYBOARD_ONLY);
        sm_set_authentication_requirements(SM_AUTHREQ_SECURE_CONNECTION | SM_AUTHREQ_BONDING);

        hci_event_callback_registration.callback = &packet_handler;
        hci_add_event_handler(&hci_event_callback_registration);

        gap_set_scan_parameters(0, 0x0030, 0x0030);

        hci_power_control(HCI_POWER_ON);

        printf("Bluetooth central initialized\n");
        return true;
    }

    // Check if device advertises our service UUID
    static bool has_our_service_uuid(const uint8_t *adv_data, uint8_t adv_len)
    {
        uint8_t pos = 0;
        while (pos < adv_len)
        {
            uint8_t len = adv_data[pos];
            if (len == 0)
                break;

            uint8_t type = adv_data[pos + 1];

            // Check for Complete/Incomplete List of 128-bit Service UUIDs
            if (type == 0x06 || type == 0x07)
            {
                // Compare UUID (skip length and type bytes)
                if (len == 17 && memcmp(&adv_data[pos + 2], expected_service_uuid, 16) == 0)
                {
                    return true;
                }
            }

            pos += len + 1;
        }
        return false;
    }

    // Check if device is already registered or connected
    bool is_device_registered(const bd_addr_t address)
    {
        for (const auto &device : registered_devices)
        {
            if (memcmp(device.id, address, 6) == 0)
            {
                return true;
            }
        }
        return false;
    }

    static void packet_handler(uint8_t packet_type, uint16_t channel, uint8_t *packet, uint16_t size)
    {
        UNUSED(channel);
        UNUSED(size);

        if (packet_type != HCI_EVENT_PACKET)
            return;

        switch (hci_event_packet_get_type(packet))
        {
        case GAP_EVENT_ADVERTISING_REPORT:
        {
            bd_addr_t address;
            gap_event_advertising_report_get_address(packet, address);
            uint8_t length = gap_event_advertising_report_get_data_length(packet);
            const uint8_t *data = gap_event_advertising_report_get_data(packet);

            // Only process if it has our service UUID and not already registered
            if (has_our_service_uuid(data, length) && !instance->is_device_registered(address))
            {
                printf("Found matching device: %02X:%02X:%02X:%02X:%02X:%02X\n",
                       address[0], address[1], address[2], address[3], address[4], address[5]);

                // Stop scanning temporarily
                gap_stop_scan();
                instance->scanning = false;

                // Initiate connection to this specific device
                uint8_t addr_type = gap_event_advertising_report_get_address_type(packet);
                gap_connect(address, (bd_addr_type_t)addr_type);
            }
            break;
        }

        case HCI_EVENT_LE_META:
            switch (hci_event_le_meta_get_subevent_code(packet))
            {
            case HCI_SUBEVENT_LE_CONNECTION_COMPLETE:
            {
                hci_con_handle_t handle = hci_subevent_le_connection_complete_get_connection_handle(packet);
                bd_addr_t address;
                hci_subevent_le_connection_complete_get_peer_address(packet, address);

                printf("Connected to device, handle: 0x%04x\n", handle);

                // Register the device
                char token[32];
                snprintf(token, sizeof(token), "TOKEN_%02X%02X%02X",
                         address[0], address[1], address[2]);
                instance->registerDevice(address, token, "sensor");

                // Update connection handle
                for (auto &device : instance->registered_devices)
                {
                    if (memcmp(device.id, address, 6) == 0)
                    {
                        device.connection_handle = handle;
                        break;
                    }
                }

                // Resume scanning for more devices
                gap_start_scan();
                instance->scanning = true;
                break;
            }
            }
            break;

        case HCI_EVENT_DISCONNECTION_COMPLETE:
        {
            hci_con_handle_t handle = hci_event_disconnection_complete_get_connection_handle(packet);
            printf("Disconnected, handle: 0x%04x\n", handle);

            // Mark device as inactive
            for (auto &device : instance->registered_devices)
            {
                if (device.connection_handle == handle)
                {
                    device.active = false;
                    device.connection_handle = HCI_CON_HANDLE_INVALID;
                    break;
                }
            }
            break;
        }
        }
    }

    void startScanning()
    {
        printf("Starting BLE scan for devices with our service UUID...\n");
        gap_set_scan_parameters(1, 0x0030, 0x0030);
        gap_start_scan();
        scanning = true;
    }

    bool registerDevice(const uint8_t *device_id, const char *token, const char *device_type)
    {
        Device new_device;
        memcpy(new_device.id, device_id, 6);
        strncpy(new_device.token, token, sizeof(new_device.token) - 1);
        strncpy(new_device.type, device_type, sizeof(new_device.type) - 1);
        new_device.active = true;
        new_device.last_seen = to_ms_since_boot(get_absolute_time());
        new_device.connection_handle = HCI_CON_HANDLE_INVALID;

        registered_devices.push_back(new_device);

        printf("Device registered: ");
        for (int i = 0; i < 6; i++)
        {
            printf("%02X", device_id[i]);
        }
        printf(" Type: %s\n", device_type);

        return true;
    }

    static err_t tcp_client_sent(void *arg, struct tcp_pcb *tpcb, u16_t len)
    {
        printf("Data sent: %d bytes\n", len);
        tcp_close(tpcb);
        return ERR_OK;
    }

    static err_t tcp_client_connected(void *arg, struct tcp_pcb *tpcb, err_t err)
    {
        if (err != ERR_OK)
        {
            printf("Connection failed\n");
            return err;
        }

        printf("Connected to server\n");
        return ERR_OK;
    }

    bool forwardToWebApp(const char *data)
    {
        if (!wifi_connected)
        {
            printf("WiFi not connected\n");
            return false;
        }

        char request[512];
        snprintf(request, sizeof(request),
                 "POST /api/data HTTP/1.1\r\n"
                 "Host: %s\r\n"
                 "Content-Type: application/json\r\n"
                 "Authorization: Bearer %s\r\n"
                 "Content-Length: %d\r\n"
                 "\r\n"
                 "%s",
                 WEBAPP_HOST, API_KEY, strlen(data), data);

        ip_addr_t server_ip;
        IP4_ADDR(&server_ip, 127, 0, 0, 1);

        tcp_client = tcp_new();
        if (!tcp_client)
        {
            printf("Failed to create TCP client\n");
            return false;
        }

        tcp_sent(tcp_client, tcp_client_sent);

        err_t err = tcp_connect(tcp_client, &server_ip, WEBAPP_PORT, tcp_client_connected);
        if (err != ERR_OK)
        {
            printf("TCP connect failed: %d\n", err);
            return false;
        }

        tcp_write(tcp_client, request, strlen(request), TCP_WRITE_FLAG_COPY);
        tcp_output(tcp_client);

        printf("Forwarded to webapp\n");
        return true;
    }

    void handleIncomingData(const char *data)
    {
        printf("Received: %s\n", data);
        forwardToWebApp(data);
    }

    void listDevices()
    {
        printf("\n=== Registered Devices ===\n");
        for (size_t i = 0; i < registered_devices.size(); i++)
        {
            printf("%zu. Type: %s, ID: ", i + 1, registered_devices[i].type);
            for (int j = 0; j < 6; j++)
            {
                printf("%02X", registered_devices[i].id[j]);
            }
            printf(", Active: %s\n", registered_devices[i].active ? "Yes" : "No");
        }
    }

    void run()
    {
        if (!initialize())
            return;
        if (!connectToWiFi())
            return;
        if (!initializeBluetooth())
            return;

        startScanning();

        printf("Central Controller running...\n");

        while (true)
        {
            uint32_t current_time = to_ms_since_boot(get_absolute_time());
            for (auto &device : registered_devices)
            {
                if (current_time - device.last_seen > 60000)
                {
                    device.active = false;
                }
            }

            cyw43_arch_poll();

            cyw43_arch_gpio_put(0, 1);
            sleep_ms(100);
            cyw43_arch_gpio_put(0, 0);
            sleep_ms(4900);
        }
    }
};

int main()
{
    CentralController controller;
    controller.run();
    return 0;
}