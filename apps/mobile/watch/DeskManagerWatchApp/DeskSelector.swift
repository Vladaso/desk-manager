//
//  DeskSelector.swift
//  DeskManagerWatchApp
//
//  Created by Adam Soták on 01/12/2025.
//

import SwiftUI

struct DeskSelector: View {
  @Environment(\.dismiss) private var dismiss
  @EnvironmentObject private var viewModel: ViewModel
  
  var body: some View {
    List(viewModel.desks, id: \.id) { desk in
      Button {
        viewModel.selectDesk(desk: desk)
        dismiss()
      } label: {
        HStack {
          if viewModel.selectedDesk?.id == desk.id {
            Image(systemName: "checkmark")
          }
          Text(desk.name)
        }
      }
    }
    .overlay(Group {
      if viewModel.desks.isEmpty {
        ProgressView()
      }
    })
  }
}

#Preview {
  DeskSelector()
}
