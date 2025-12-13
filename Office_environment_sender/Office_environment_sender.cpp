#include <stdio.h>
#include <stdint.h>
#include "pico/stdlib.h"
#include "pico/cyw43_arch.h"
#include "pico/unique_id.h"
#include "hardware/adc.h"
#include "hardware/i2c.h"
#include "lwip/pbuf.h"
#include "lwip/tcp.h"
#include "lwip/dns.h"
#include <string.h>

#define WIFI_SSID "YOUR_WIFI_SSID"
#define WIFI_PASSWORD "YOUR_WIFI_PASSWORD"
#define WEBAPP_HOST "192.168.1.100" // This should be changed either to localhost or to the actual webapp IP/domain
#define WEBAPP_PORT 5000
#define API_KEY "example_api_key"

#define I2C_PORT i2c0
#define I2C_SDA 4
#define I2C_SCL 5
#define SHTC3_ADDR 0x70
#define LIGHT_SENSOR_PIN 27

#define SHTC3_WAKEUP 0x3517
#define SHTC3_SLEEP 0xB098
#define SHTC3_MEASURE_NORMAL 0x7866

class EnvironmentSensor
{
private:
    uint8_t device_id[6];
    char serial_number[20];
    bool wifi_connected;
    struct tcp_pcb *tcp_client;

    struct SensorData
    {
        float temperature;
        float humidity;
        float light_level;
        uint32_t timestamp;
        uint8_t device_id[6];
    };

    void generateSerialNumber()
    {
        snprintf(serial_number, sizeof(serial_number),
                 "ENVI-%02X%02X-%02X%02X-%02X%02X",
                 device_id[0], device_id[1],
                 device_id[2], device_id[3],
                 device_id[4], device_id[5]);
    }

public:
    EnvironmentSensor() : wifi_connected(false), tcp_client(nullptr)
    {
        pico_get_unique_board_id((pico_unique_board_id_t *)device_id);
        generateSerialNumber();
    }

    bool readSHTC3(float &temperature, float &humidity)
    {
        uint8_t cmd[2];
        uint8_t data[6];

        cmd[0] = (SHTC3_WAKEUP >> 8) & 0xFF;
        cmd[1] = SHTC3_WAKEUP & 0xFF;
        if (i2c_write_timeout_us(I2C_PORT, SHTC3_ADDR, cmd, 2, false, 10000) < 0)
        {
            return false;
        }
        sleep_ms(1);

        cmd[0] = (SHTC3_MEASURE_NORMAL >> 8) & 0xFF;
        cmd[1] = SHTC3_MEASURE_NORMAL & 0xFF;
        if (i2c_write_timeout_us(I2C_PORT, SHTC3_ADDR, cmd, 2, false, 10000) < 0)
        {
            return false;
        }
        sleep_ms(13);

        if (i2c_read_timeout_us(I2C_PORT, SHTC3_ADDR, data, 6, false, 10000) < 0)
        {
            return false;
        }

        cmd[0] = (SHTC3_SLEEP >> 8) & 0xFF;
        cmd[1] = SHTC3_SLEEP & 0xFF;
        i2c_write_timeout_us(I2C_PORT, SHTC3_ADDR, cmd, 2, false, 10000);

        uint16_t temp_raw = (data[0] << 8) | data[1];
        temperature = -45.0f + 175.0f * (float)temp_raw / 65535.0f;

        uint16_t hum_raw = (data[3] << 8) | data[4];
        humidity = 100.0f * (float)hum_raw / 65535.0f;

        if (humidity < 0.0f)
            humidity = 0.0f;
        if (humidity > 100.0f)
            humidity = 100.0f;

        return true;
    }

    bool initialize()
    {
        stdio_init_all();
        sleep_ms(2000);

        printf("\n=== Environment Sensor Starting ===\n");

        if (cyw43_arch_init())
        {
            printf("Failed to initialize WiFi chip\n");
            return false;
        }

        cyw43_arch_enable_sta_mode();
        printf("WiFi chip initialized\n");

        i2c_init(I2C_PORT, 100000);
        gpio_set_function(I2C_SDA, GPIO_FUNC_I2C);
        gpio_set_function(I2C_SCL, GPIO_FUNC_I2C);
        gpio_pull_up(I2C_SDA);
        gpio_pull_up(I2C_SCL);

        adc_init();
        adc_gpio_init(LIGHT_SENSOR_PIN);

        printf("SHTC3 on I2C, Light sensor on GP%d\n", LIGHT_SENSOR_PIN);
        printf("Device ID: ");
        for (int i = 0; i < 6; i++)
        {
            printf("%02X", device_id[i]);
        }
        printf("\n");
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

    float readLightLevel()
    {
        adc_select_input(1);
        uint16_t raw = adc_read();
        return 100.0f - ((raw / 4095.0f) * 100.0f);
    }

    SensorData readSensorData()
    {
        SensorData data;

        if (!readSHTC3(data.temperature, data.humidity))
        {
            data.temperature = 0.0f;
            data.humidity = 0.0f;
        }

        data.light_level = readLightLevel();
        data.timestamp = to_ms_since_boot(get_absolute_time());
        memcpy(data.device_id, device_id, 6);

        return data;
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

    bool sendToWebApp(const SensorData &data)
    {
        if (!wifi_connected)
        {
            printf("WiFi not connected\n");
            return false;
        }

        char json_data[320];
        snprintf(json_data, sizeof(json_data),
                 "{\"serial\":\"%s\",\"id\":\"%02X%02X%02X\",\"temp\":%.1f,\"hum\":%.1f,\"light\":%.1f,\"time\":%lu}",
                 serial_number,
                 device_id[0], device_id[1], device_id[2],
                 data.temperature, data.humidity, data.light_level,
                 data.timestamp);

        char request[512];
        snprintf(request, sizeof(request),
                 "POST /api/sensor-data HTTP/1.1\r\n"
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

        printf("Data sent to webapp\n");
        return true;
    }

    void run()
    {
        if (!initialize())
            return;
        if (!connectToWiFi())
            return;

        printf("Starting sensor loop...\n");

        while (true)
        {
            SensorData data = readSensorData();

            printf("Temp: %.1f°C, Hum: %.1f%%, Light: %.1f%%\n",
                   data.temperature, data.humidity, data.light_level);
            printf("Serial: %s\n", serial_number);

            sendToWebApp(data);

            sleep_ms(5000);
        }
    }
};

int main()
{
    EnvironmentSensor sensor;
    sensor.run();
    return 0;
}