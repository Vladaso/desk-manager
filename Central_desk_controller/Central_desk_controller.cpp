#include <stdio.h>
#include "pico/stdlib.h"
#include "pico/cyw43_arch.h"
#include "pico/unique_id.h"
#include "lwip/pbuf.h"
#include "lwip/tcp.h"
#include "lwip/dns.h"
#include <string.h>

#define WIFI_SSID "YOUR_WIFI_SSID"
#define WIFI_PASSWORD "YOUR_WIFI_PASSWORD"
#define WEBAPP_HOST "192.168.1.100" // Replace with actual webapp IP
#define WEBAPP_PORT 5000
#define API_KEY "example_api_key"

#define BUTTON_PIN 10

class ButtonController
{
private:
    bool wifi_connected;
    struct tcp_pcb *tcp_client;
    bool button_pressed_last;
    uint8_t device_id[6];
    char serial_number[20];

    void generateSerialNumber()
    {
        snprintf(serial_number, sizeof(serial_number),
                 "BUTN-%02X%02X-%02X%02X-%02X%02X",
                 device_id[0], device_id[1],
                 device_id[2], device_id[3],
                 device_id[4], device_id[5]);
    }

public:
    ButtonController() : wifi_connected(false), tcp_client(nullptr), button_pressed_last(false)
    {
        pico_get_unique_board_id((pico_unique_board_id_t *)device_id);
        generateSerialNumber();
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

        // Initialize button
        gpio_init(BUTTON_PIN);
        gpio_set_dir(BUTTON_PIN, GPIO_IN);
        gpio_pull_up(BUTTON_PIN);

        printf("Button Controller initialized\n");
        printf("Serial Number: %s\n", serial_number);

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

    bool sendButtonPress()
    {
        if (!wifi_connected)
        {
            printf("WiFi not connected\n");
            return false;
        }

        char json_data[256];
        snprintf(json_data, sizeof(json_data),
                 "{\"serial\":\"%s\",\"button\":\"pressed\",\"time\":%lu}",
                 serial_number,
                 to_ms_since_boot(get_absolute_time()));

        char request[512];
        snprintf(request, sizeof(request),
                 "POST /api/button HTTP/1.1\r\n"
                 "Host: %s\r\n"
                 "Content-Type: application/json\r\n"
                 "Authorization: Bearer %s\r\n"
                 "Content-Length: %d\r\n"
                 "\r\n"
                 "%s",
                 WEBAPP_HOST, API_KEY, strlen(json_data), json_data);

        ip_addr_t server_ip;
        ipaddr_aton(WEBAPP_HOST, &server_ip);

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
            printf("TCP connect failed\n");
            tcp_close(tcp_client);
            return false;
        }

        tcp_write(tcp_client, request, strlen(request), TCP_WRITE_FLAG_COPY);
        tcp_output(tcp_client);

        printf("Button press sent to webapp\n");
        return true;
    }

    void run()
    {
        if (!initialize())
            return;
        if (!connectToWiFi())
            return;

        printf("Button Controller running...\n");
        printf("Press button on GP%d to send request\n", BUTTON_PIN);

        while (true)
        {
            bool button_pressed = !gpio_get(BUTTON_PIN); // Active low with pull-up

            if (button_pressed && !button_pressed_last)
            {
                printf("Button pressed!\n");
                printf("Serial: %s\n", serial_number);
                sendButtonPress();
            }

            button_pressed_last = button_pressed;

            cyw43_arch_gpio_put(CYW43_WL_GPIO_LED_PIN, button_pressed ? 1 : 0);

            sleep_ms(50); // Debounce delay
        }
    }
};

int main()
{
    ButtonController controller;
    controller.run();
    return 0;
}