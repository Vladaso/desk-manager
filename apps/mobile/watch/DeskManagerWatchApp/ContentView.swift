//
//  ContentView.swift
//  DeskManager Watch App
//
//  Created by Adam Soták on 18/10/2025.
//

import SwiftUI

struct LongPressButton: View {
  let icon: String
  let color: Color
  let onTap: () -> Void
  let onLongPressStart: () -> Void
  let onRelease: () -> Void
  
  @State private var longPressTimer: Timer?
  @State private var isLongPressing = false
  
  private let longPressDelay: TimeInterval = 0.5
  
  var body: some View {
    Button {} label: {
      Image(systemName: icon)
    }
    .foregroundStyle(color)
    .simultaneousGesture(
      DragGesture(minimumDistance: 0)
        .onChanged { _ in
          if longPressTimer == nil {
            handlePressStart()
          }
        }
        .onEnded { _ in
          handlePressEnd()
        }
    )
  }
  
  private func handlePressStart() {
    isLongPressing = false
    
    // Start timer to detect long press
    longPressTimer = Timer.scheduledTimer(withTimeInterval: longPressDelay, repeats: false) { _ in
      // Long press detected
      isLongPressing = true
      onLongPressStart()
    }
  }
  
  private func handlePressEnd() {
    longPressTimer?.invalidate()
    longPressTimer = nil
    
    if isLongPressing {
      // Was a long press - stop the continuous updates
      onRelease()
      isLongPressing = false
    } else {
      // Was a quick tap - perform single action
      onTap()
    }
  }
}

struct ContentView: View {
    @StateObject private var viewModel = ViewModel()

    var body: some View {
        VStack {
          Text("\(viewModel.height) cm")
            .font(.system(size: 36.0))
          
          Spacer()
            .frame(height: 20.0)
          
          LongPressButton(
            icon: "chevron.up",
            color: .green,
            onTap: {
              viewModel.incrementOnce()
            },
            onLongPressStart: {
              viewModel.startIncreasingHeight()
            },
            onRelease: {
              viewModel.stopHeightUpdates()
            }
          )
          
          LongPressButton(
            icon: "chevron.down",
            color: .gray,
            onTap: {
              viewModel.decrementOnce()
            },
            onLongPressStart: {
              viewModel.startDecreasingHeight()
            },
            onRelease: {
              viewModel.stopHeightUpdates()
            }
          )
        }
        .padding()
    }
}

#Preview {
    ContentView()
}
