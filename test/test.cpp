#include <stdio.h>
#include <stdint.h>
#include "pico/stdlib.h"
#include "hardware/gpio.h"
#include "hardware/i2c.h"

#define I2C_PORT i2c0
#define I2C_SDA 4
#define I2C_SCL 5
#define SHTC3_ADDR 0x70

// SHTC3 commands (from datasheet)
#define SHTC3_WAKEUP 0x3517         // Wake up from sleep
#define SHTC3_SLEEP 0xB098          // Enter sleep mode
#define SHTC3_SOFT_RESET 0x805D     // Soft reset
#define SHTC3_READ_ID 0xEFC8        // Read ID register
#define SHTC3_MEASURE_NORMAL 0x7866 // Normal mode, T first, clock stretching disabled

bool shtc3_read(float &temperature, float &humidity)
{
    uint8_t cmd[2];
    uint8_t data[6];

    // Wake up the sensor
    cmd[0] = (SHTC3_WAKEUP >> 8) & 0xFF;
    cmd[1] = SHTC3_WAKEUP & 0xFF;
    if (i2c_write_timeout_us(I2C_PORT, SHTC3_ADDR, cmd, 2, false, 10000) < 0)
    {
        printf("  Failed to wake SHTC3\n");
        return false;
    }
    sleep_ms(1); // Wait for wake-up

    // Send measurement command
    cmd[0] = (SHTC3_MEASURE_NORMAL >> 8) & 0xFF;
    cmd[1] = SHTC3_MEASURE_NORMAL & 0xFF;
    if (i2c_write_timeout_us(I2C_PORT, SHTC3_ADDR, cmd, 2, false, 10000) < 0)
    {
        printf("  Failed to send measurement command\n");
        return false;
    }
    sleep_ms(13); // Wait for measurement (max 12.1ms according to datasheet)

    // Read 6 bytes: T_MSB, T_LSB, T_CRC, RH_MSB, RH_LSB, RH_CRC
    if (i2c_read_timeout_us(I2C_PORT, SHTC3_ADDR, data, 6, false, 10000) < 0)
    {
        printf("  Failed to read data\n");
        return false;
    }

    printf("  Raw data: %02X %02X %02X %02X %02X %02X\n",
           data[0], data[1], data[2], data[3], data[4], data[5]);

    // Put sensor back to sleep to save power
    cmd[0] = (SHTC3_SLEEP >> 8) & 0xFF;
    cmd[1] = SHTC3_SLEEP & 0xFF;
    i2c_write_timeout_us(I2C_PORT, SHTC3_ADDR, cmd, 2, false, 10000);

    // Convert temperature (formula from SHTC3 datasheet)
    uint16_t temp_raw = (data[0] << 8) | data[1];
    temperature = -45.0f + 175.0f * (float)temp_raw / 65535.0f;

    // Convert humidity (formula from SHTC3 datasheet)
    uint16_t hum_raw = (data[3] << 8) | data[4];
    humidity = 100.0f * (float)hum_raw / 65535.0f;

    // Clamp humidity
    if (humidity < 0.0f)
        humidity = 0.0f;
    if (humidity > 100.0f)
        humidity = 100.0f;

    return true;
}

int main()
{
    stdio_init_all();

    printf("\n\nStarting in...\n");
    for (int i = 10; i > 0; i--)
    {
        printf("%d...\n", i);
        sleep_ms(1000);
    }

    printf("\n=== PicoBricks SHTC3 Temperature & Humidity Monitor ===\n\n");

    // Initialize I2C
    printf("Initializing I2C on GP%d (SDA) and GP%d (SCL)...\n", I2C_SDA, I2C_SCL);
    i2c_init(I2C_PORT, 100000); // 100kHz
    gpio_set_function(I2C_SDA, GPIO_FUNC_I2C);
    gpio_set_function(I2C_SCL, GPIO_FUNC_I2C);
    gpio_pull_up(I2C_SDA);
    gpio_pull_up(I2C_SCL);
    printf("I2C initialized!\n\n");

    // Check if SHTC3 is present
    printf("Checking for SHTC3 at address 0x%02X...\n", SHTC3_ADDR);
    uint8_t data;
    if (i2c_read_timeout_us(I2C_PORT, SHTC3_ADDR, &data, 1, false, 5000) < 0)
    {
        printf("✗ SHTC3 not found at 0x%02X!\n", SHTC3_ADDR);
        return 0;
    }
    printf("✓ SHTC3 detected!\n\n");

    printf("Starting continuous readings...\n\n");

    int count = 0;
    while (true)
    {
        printf("--- Reading #%d ---\n", ++count);

        float temperature, humidity;

        if (shtc3_read(temperature, humidity))
        {
            printf("  Temperature: %.1f°C\n", temperature);
            printf("  Humidity: %.1f%%\n", humidity);
        }
        else
        {
            printf("✗ FAILED to read SHTC3 sensor\n");
        }

        printf("\n");
        sleep_ms(2000);
    }

    return 0;
}