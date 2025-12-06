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
set(PICO_BOARD pico2_w CACHE STRING "Board type")

# Pull in Raspberry Pi Pico SDK (must be before project)
include(pico_sdk_import.cmake)

# Enable CYW43 support
set(PICO_CYW43_SUPPORTED 1)

project(Central_desk_controller C CXX ASM)

# Initialise the Raspberry Pi Pico SDK
pico_sdk_init()

# Add executable. Default name is the project name, version 0.1

add_executable(Central_desk_controller Central_desk_controller.cpp )

pico_set_program_name(Central_desk_controller "Central_desk_controller")
pico_set_program_version(Central_desk_controller "0.1")

# Modify the below lines to enable/disable output over UART/USB
pico_enable_stdio_uart(Central_desk_controller 0)
pico_enable_stdio_usb(Central_desk_controller 1)

# Add the standard library to the build
target_link_libraries(Central_desk_controller
        pico_stdlib
        pico_cyw43_arch_lwip_threadsafe_background
        pico_btstack_ble
        pico_btstack_cyw43
)

# Add the standard include files to the build
target_include_directories(Central_desk_controller PRIVATE
        ${CMAKE_CURRENT_LIST_DIR}
)

pico_add_extra_outputs(Central_desk_controller)


