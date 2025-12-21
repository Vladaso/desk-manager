//
//  Receiver.swift
//  WatchModule
//
//  Created by Adam Soták on 18/10/2025.
//

import Foundation
import WatchConnectivity

class Receiver: NSObject, WCSessionDelegate {
  override init() {
    super.init()
    WCSession.default.delegate = self
    WCSession.default.activate()
  }

  func sendToWatch(data: [String: Any]) throws {
    guard WCSession.default.activationState == .activated else {
      throw NSError(domain: "WatchModule", code: 1, userInfo: [NSLocalizedDescriptionKey: "WCSession is not activated"])
    }
    try WCSession.default.updateApplicationContext(data)
  }

  // Required WCSessionDelegate methods
  func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {}
  func sessionDidBecomeInactive(_ session: WCSession) {}
  func sessionDidDeactivate(_ session: WCSession) {}
}
