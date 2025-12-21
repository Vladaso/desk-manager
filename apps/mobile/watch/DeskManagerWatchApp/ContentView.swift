//
//  ContentView.swift
//  DeskManager Watch App
//
//  Created by Adam Soták on 18/10/2025.
//

import SwiftUI

struct ContentView: View {
  @EnvironmentObject private var viewModel: ViewModel
  
  var body: some View {
    NavigationStack(path: $viewModel.route) {
      if !viewModel.desks.isEmpty {
        ScrollView {
          VStack {
            Text("\(Double(viewModel.heightMm) / 10.0, specifier: "%.1f") cm")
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
          .toolbar {
            ToolbarItem(placement: .topBarLeading) {
              Text(viewModel.selectedDesk?.name ?? "")
            }
            
            ToolbarItem(placement: .topBarTrailing) {
              Button {
                viewModel.route.append("DeskSelector")
              } label: {
                Image(systemName: "table.furniture")
              }
            }
          }
          .navigationDestination(for: String.self) { value in
            if value == "DeskSelector" {
              DeskSelector()
            }
          }
          
          Spacer()
            .frame(height: 20.0)
          
          VStack(spacing: 12.0) {
            ForEach(viewModel.deskPresets) { deskPreset in
              Button {
                viewModel.dispatchPreset(heightMm: deskPreset.heightMm)
              } label: {
                Text("\(Double(deskPreset.heightMm) / 10.0, specifier: "%.1f") cm")
                  .font(.system(size: 24.0))
              }
              .controlSize(.large)
            }
          }
        }
      } else {
        Text("No desks available")
      }
    }
  }
}

#Preview {
  ContentView()
}
