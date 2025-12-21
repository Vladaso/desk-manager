//
//  ViewModel.swift
//  DeskManager Watch App
//
//  Created by Adam Soták on 18/10/2025.
//

import Foundation
import WatchConnectivity
import SwiftUI

enum HeightUpdateMode {
  case up
  case down
}

@MainActor
class ViewModel: NSObject, ObservableObject, WCSessionDelegate {
  @Published var isLoggedIn: Bool = WatchDataManager.shared.isLoggedIn()
  
  @Published private(set) var heightMm: Int = 0
  @Published var route = NavigationPath()
  
  @Published var desks: [Desk] = []
  @Published var selectedDesk: Desk? = nil
  @Published var deskPresets: [DeskPreset] = []
  
  private func setHeight(_ newValue: Int) {
    let clamped = max(0, newValue)
    if clamped != heightMm {
      heightMm = clamped
    }
  }
  
  private var updateMode: HeightUpdateMode? = nil
  private var timer: Timer?
  
  override init() {
    super.init()
    
    WCSession.default.delegate = self
    WCSession.default.activate()
    
    Task { @MainActor in
      await syncDesks()
    }
  }
  
  private func startHeightUpdates() {
    timer?.invalidate()
    timer = Timer.scheduledTimer(withTimeInterval: 0.2, repeats: true) { [weak self] _ in
      guard let self = self else { return }
      DispatchQueue.main.async {
        switch self.updateMode {
        case .up:
          if ((self.heightMm) > Constants.MAX_HEIGHT_DEFAULT) {
            return
          }
          
          self.setHeight(self.heightMm + 10)
        case .down:
          if ((self.heightMm) < Constants.MIN_HEIGHT_DEFAULT) {
            return
          }
          
          self.setHeight(self.heightMm - 10)
        default:
          return
        }
      }
    }
  }
  
  private func syncDesks() async {
    desks = await WatchDataManager.shared.fetchDesks()
    selectedDesk = desks.first
    
    guard let id = selectedDesk?.id else {
      return
    }
    
    heightMm = await WatchDataManager.shared.fetchDeskHeightById(id)
    deskPresets = await WatchDataManager.shared.fetchDeskPresetsById(id)
  }
  
  func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {}
  func session(_ session: WCSession, didReceiveMessage message: [String : Any]) {}
  func session(_ session: WCSession, didReceiveMessage message: [String : Any], replyHandler: @escaping ([String : Any]) -> Void) {}
  
  // Handle application context updates (for background updates when watch isn't immediately reachable)
  func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String : Any]) {
    print("Watch received application context:", applicationContext)
    
    let authState = applicationContext["authState"] as? String == "true"
    let sessionToken = applicationContext["sessionToken"] as? String
    
    if authState == true, let token = sessionToken, !token.isEmpty {
      WatchDataManager.shared.storeSessionToken(token)
      self.isLoggedIn = true
      
      Task {
        await syncDesks()
      }
    } else {
      WatchDataManager.shared.storeSessionToken(nil)
      self.isLoggedIn = false
      
      self.desks = []
    }
  }
  
  func startIncreasingHeight() {
    updateMode = .up
    startHeightUpdates()
  }
  
  func startDecreasingHeight() {
    updateMode = .down
    startHeightUpdates()
  }
  
  func stopHeightUpdates() {
    timer?.invalidate()
    timer = nil
    moveCurrentDesk(heightMm: heightMm)
  }
  
  // Increment height by 10 for quick tap
  func incrementOnce() {
    setHeight(heightMm + 10)
  }
  
  // Decrement height by 10 for quick tap
  func decrementOnce() {
    setHeight(heightMm - 10)
  }
  
  func selectDesk(desk: Desk) {
    selectedDesk = desk
    Task {
      heightMm = await WatchDataManager.shared.fetchDeskHeightById(desk.id)
      self.deskPresets = await WatchDataManager.shared.fetchDeskPresetsById(desk.id)
    }
  }
  
  func dispatchPreset(heightMm: Int) {
    Task {
      guard let deskId = selectedDesk?.id else { return }
      _ = await WatchDataManager.shared.sendMoveCommand(deskId: deskId, height: heightMm)
      setHeight(heightMm)
    }
  }
  
  func moveCurrentDesk(heightMm: Int) {
    Task {
      guard let deskId = selectedDesk?.id else { return }
      _ = await WatchDataManager.shared.sendMoveCommand(deskId: deskId, height: heightMm)
    }
  }
}
