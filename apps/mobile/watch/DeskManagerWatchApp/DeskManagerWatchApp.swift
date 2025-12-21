//
//  DeskManagerApp.swift
//  DeskManager Watch App
//
//  Created by Adam Soták on 18/10/2025.
//

import SwiftUI

@main
struct DeskManager_Watch_AppApp: App {
  @StateObject private var viewModel = ViewModel()
  
  var body: some Scene {
    WindowGroup {
      if viewModel.isLoggedIn {
        ContentView()
      } else {
        LoggedOutView()
      }
    }
    .environmentObject(viewModel)
  }
}
