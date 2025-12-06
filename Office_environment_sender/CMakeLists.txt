# Generated Cmake Pico project file

cmake_minimum_required(VERSION 3.13)

set(CMAKE_C_STANDARD 11)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)

# Initialise pico_sdk from installed location
# (note this can come from environment, CMake cache etc)

# == DO NOT EDIT THE FOLLOWING LINES for the Raspberry Pi Pico VS Code Extension to work ==
if(WIN32)
    set(USERHOME $ENV{USERPROFILE})
else()
    set(USERHOME $ENV{HOME})
endif()
set(sdkVersion 2.2.0)
set(toolchainVersion 14_2_Rel1)
set(picotoolVersion 2.2.0-a4)
set(picoVscode ${USERHOME}/.pico-sdk/cmake/pico-vscode.cmake)
if (EXISTS ${picoVscode})
    include(${picoVscode})
endif()
# ====================================================================================
set(PICO_BOARD pico_w CACHE STRING "Board type")

# Pull in Raspberry Pi Pico SDK (must be before project)
include(pico_sdk_import.cmake)

project(Office_environment_sender C CXX ASM)

# Initialise the Raspberry Pi Pico SDK
pico_sdk_init()

# Add executable. Default name is the project name, version 0.1

add_executable(Office_environment_sender Office_environment_sender.cpp )

pico_set_program_name(Office_environment_sender "Office_environment_sender")
pico_set_program_version(Office_environment_sender "0.1")

# Modify the below lines to enable/disable output over UART/USB
pico_enable_stdio_uart(Office_environment_sender 0)
pico_enable_stdio_usb(Office_environment_sender 1)

# Add the standard library to the build
target_link_libraries(Office_environment_sender
        pico_stdlib)

# Add the standard include files to the build
target_include_directories(Office_environment_sender PRIVATE
        ${CMAKE_CURRENT_LIST_DIR}
)

# Add any user requested libraries
target_link_libraries(Office_environment_sender 
        
        )

pico_add_extra_outputs(Office_environment_sender)

# Generate GATT header from service definition
pico_btstack_make_gatt_header(Office_environment_sender PRIVATE "${CMAKE_CURRENT_LIST_DIR}/sensor_service.gatt")

# Add all required libraries for Bluetooth, WiFi chip, and sensors
target_link_libraries(Office_environment_sender
    pico_stdlib
    pico_cyw43_arch_lwip_threadsafe_background
    pico_btstack_ble
    pico_btstack_cyw43
    hardware_adc
    hardware_i2c
    pico_unique_id
)

