#include <stdio.h>
#include <stdint.h>
#include "pico/stdlib.h"
#include "pico/cyw43_arch.h"
#include "pico/unique_id.h"
#include "hardware/adc.h"
#include "hardware/i2c.h"
#include <string.h>

#include "btstack.h"
#include "ble/gatt-service/battery_service_server.h"
#include "sensor_service.h"

#define I2C_PORT i2c0
#define I2C_SDA 4
#define I2C_SCL 5
#define SHTC3_ADDR 0x70
#define LIGHT_SENSOR_PIN 27

#define SHTC3_WAKEUP 0x3517
#define SHTC3_SLEEP 0xB098
#define SHTC3_MEASURE_NORMAL 0x7866

#define DEVICE_NAME "TempSensor"
#define PAIRING_PIN 123456

#define SERVICE_UUID 0x12, 0x34, 0x56, 0x78, 0x12, 0x34, 0x56, 0x78, 0x12, 0x34, 0x56, 0x78, 0x9A, 0xBC, 0xDE, 0xF0

static uint8_t adv_data[] = {
    0x02, 0x01, 0x06,
    0x11, 0x07, SERVICE_UUID,
    0x0B, 0x09, 'T', 'e', 'm', 'p', 'S', 'e', 'n', 's', 'o', 'r'};

class EnvironmentSensor
{
private:
    uint8_t device_id[6];
    bool paired;
    char pairing_token[32];
    hci_con_handle_t connection_handle;
    uint16_t sensor_value_handle;
    static btstack_packet_callback_registration_t hci_event_callback_registration;
    static btstack_packet_callback_registration_t sm_event_callback_registration;
    static EnvironmentSensor *instance;

    struct SensorData
    {
        float temperature;
        float humidity;
        float light_level;
        uint32_t timestamp;
        uint8_t device_id[6];
    };

public:
    EnvironmentSensor() : paired(false), connection_handle(HCI_CON_HANDLE_INVALID)
    {
        pico_get_unique_board_id((pico_unique_board_id_t *)device_id);
        sensor_value_handle = ATT_CHARACTERISTIC_12345678_1234_5678_1234_56789ABCDEF1_01_VALUE_HANDLE;
        instance = this;
    }

    static uint16_t att_read_callback(hci_con_handle_t con_handle, uint16_t att_handle, uint16_t offset, uint8_t *buffer, uint16_t buffer_size)
    {
        UNUSED(con_handle);
        UNUSED(att_handle);
        UNUSED(offset);
        UNUSED(buffer);
        UNUSED(buffer_size);
        return 0;
    }

    static int att_write_callback(hci_con_handle_t con_handle, uint16_t att_handle, uint16_t transaction_mode, uint16_t offset, uint8_t *buffer, uint16_t buffer_size)
    {
        UNUSED(con_handle);
        UNUSED(att_handle);
        UNUSED(transaction_mode);
        UNUSED(offset);
        UNUSED(buffer);
        UNUSED(buffer_size);
        return 0;
    }

    static void packet_handler_wrapper(uint8_t packet_type, uint16_t channel, uint8_t *packet, uint16_t size)
    {
        if (instance)
        {
            instance->packet_handler_impl(packet_type, channel, packet, size);
        }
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

        return true;
    }

    bool initializeBluetooth()
    {
        l2cap_init();
        sm_init();

        att_server_init(profile_data, att_read_callback, att_write_callback);

        sm_set_io_capabilities(IO_CAPABILITY_DISPLAY_ONLY);
        sm_set_authentication_requirements(SM_AUTHREQ_SECURE_CONNECTION | SM_AUTHREQ_BONDING);
        sm_use_fixed_passkey_in_display_role(PAIRING_PIN);

        att_server_register_packet_handler(packet_handler_wrapper);
        hci_event_callback_registration.callback = &packet_handler_wrapper;
        hci_add_event_handler(&hci_event_callback_registration);

        sm_event_callback_registration.callback = &packet_handler_wrapper;
        sm_add_event_handler(&sm_event_callback_registration);

        uint16_t adv_int_min = 0x0030;
        uint16_t adv_int_max = 0x0030;
        uint8_t adv_type = 0;
        bd_addr_t null_addr;
        memset(null_addr, 0, 6);
        gap_advertisements_set_params(adv_int_min, adv_int_max, adv_type, 0, null_addr, 0x07, 0x00);
        gap_advertisements_set_data(sizeof(adv_data), (uint8_t *)adv_data);
        gap_advertisements_enable(1);

        hci_power_control(HCI_POWER_ON);

        printf("Bluetooth initialized\n");

        return true;
    }

    void packet_handler_impl(uint8_t packet_type, uint16_t channel, uint8_t *packet, uint16_t size)
    {
        UNUSED(channel);
        UNUSED(size);

        if (packet_type != HCI_EVENT_PACKET)
            return;

        switch (hci_event_packet_get_type(packet))
        {
        case HCI_EVENT_DISCONNECTION_COMPLETE:
            connection_handle = HCI_CON_HANDLE_INVALID;
            paired = false;
            printf("Disconnected\n");
            gap_advertisements_enable(1);
            break;

        case SM_EVENT_JUST_WORKS_REQUEST:
            sm_just_works_confirm(sm_event_just_works_request_get_handle(packet));
            break;

        case SM_EVENT_NUMERIC_COMPARISON_REQUEST:
            sm_numeric_comparison_confirm(sm_event_passkey_display_number_get_handle(packet));
            break;

        case SM_EVENT_PAIRING_COMPLETE:
            if (sm_event_pairing_complete_get_status(packet) == ERROR_CODE_SUCCESS)
            {
                printf("Paired\n");
                paired = true;
                connection_handle = sm_event_pairing_complete_get_handle(packet);
                snprintf(pairing_token, sizeof(pairing_token),
                         "TOKEN_%02X%02X%02X", device_id[0], device_id[1], device_id[2]);
            }
            break;
        }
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

    bool sendViaBluetooth(const SensorData &data)
    {
        if (!paired || connection_handle == HCI_CON_HANDLE_INVALID)
        {
            return false;
        }

        char payload[128];
        snprintf(payload, sizeof(payload),
                 "{\"id\":\"%02X%02X%02X\",\"temp\":%.1f,\"hum\":%.1f,\"light\":%.1f,\"time\":%lu,\"token\":\"%s\"}",
                 device_id[0], device_id[1], device_id[2],
                 data.temperature, data.humidity, data.light_level,
                 data.timestamp, pairing_token);

        att_server_notify(connection_handle, sensor_value_handle,
                          (uint8_t *)payload, strlen(payload));

        return true;
    }

    void run()
    {
        if (!initialize())
            return;
        if (!initializeBluetooth())
            return;

        printf("Starting sensor loop...\n");

        while (true)
        {
            SensorData data = readSensorData();

            printf("Temp: %.1f°C, Hum: %.1f%%, Light: %.1f%%\n",
                   data.temperature, data.humidity, data.light_level);

            if (paired)
            {
                sendViaBluetooth(data);
            }

            sleep_ms(2000);
        }
    }
};

EnvironmentSensor *EnvironmentSensor::instance = nullptr;
btstack_packet_callback_registration_t EnvironmentSensor::hci_event_callback_registration;
btstack_packet_callback_registration_t EnvironmentSensor::sm_event_callback_registration;

int main()
{
    EnvironmentSensor sensor;
    sensor.run();
    return 0;
}