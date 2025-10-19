//
//  ViewModel.swift
//  DeskManager Watch App
//
//  Created by Adam Soták on 18/10/2025.
//

import Foundation
import WatchConnectivity

enum HeightUpdateMode {
  case up
  case down
}

class ViewModel: NSObject, ObservableObject, WCSessionDelegate {
  @Published private(set) var height: Int = 0
  
  private func setHeight(_ newValue: Int) {
    let clamped = max(0, newValue)
    if clamped != height {
      height = clamped
    }
  }
  
  private var updateMode: HeightUpdateMode? = nil
  private var timer: Timer?
  
  override init() {
    super.init()
    // Make this class the delegate for accelerometer updates
    WCSession.default.delegate = self

    // Start the watch session so you can communicate with the iPhone
    WCSession.default.activate()
  }
  
  private func sendHeightUpdate() {
    WCSession.default.sendMessage(
      ["height": height],
      replyHandler: nil,
      errorHandler: { error in
        print("Error sending height update: \(error.localizedDescription)")
      }
    )
  }
  
  private func startHeightUpdates() {
    timer?.invalidate()
    timer = Timer.scheduledTimer(withTimeInterval: 0.2, repeats: true) { [weak self] _ in
      guard let self = self else { return }
      switch self.updateMode {
      case .up:
        self.setHeight(self.height + 1)
      case .down:
        self.setHeight(self.height - 1)
      default:
        return
      }
    }
  }
  
  func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {}
  
  func session(_ session: WCSession, didReceiveMessage message: [String : Any]) {
    print("Watch received message from iOS:", message)
    
    if let newHeight = message["height"] as? Int {
      DispatchQueue.main.async {
        self.setHeight(newHeight)
      }
    }
  }
  
  func session(_ session: WCSession, didReceiveMessage message: [String : Any], replyHandler: @escaping ([String : Any]) -> Void) {
    print("Watch received message with reply handler from iOS:", message)
    
    if let newHeight = message["height"] as? Int {
      DispatchQueue.main.async {
        self.setHeight(newHeight)
      }
    }
    
    replyHandler(["status": "success", "currentHeight": height])
  }
  
  // Handle application context updates (for background updates when watch isn't immediately reachable)
  func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String : Any]) {
    print("Watch received application context:", applicationContext)
    
    if let newHeight = applicationContext["height"] as? Int {
      DispatchQueue.main.async {
        self.setHeight(newHeight)
      }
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
    updateMode = nil
    self.sendHeightUpdate()
  }
  
  // Increment height by 1 for quick tap
  func incrementOnce() {
    setHeight(height + 1)
    sendHeightUpdate()
  }
  
  // Decrement height by 1 for quick tap
  func decrementOnce() {
    setHeight(height - 1)
    sendHeightUpdate()
  }
}

