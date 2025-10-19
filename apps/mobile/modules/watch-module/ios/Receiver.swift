//
//  Receiver.swift
//  WatchModule
//
//  Created by Adam Soták on 18/10/2025.
//

import Foundation
import WatchConnectivity

typealias SendEventType = (_ eventName: String, _ body: [String: Any?]) -> Void

class Receiver: NSObject, WCSessionDelegate {
  var sendEventCallback: SendEventType? = nil
  var isListening = true;

  override init() {
    super.init()
    // Set this class as the watch delegate
    WCSession.default.delegate = self
    // Start the session with the Watch
    WCSession.default.activate()
  }

  /// Register a callback to send data to RN
  func registerSendEventCallback(sendEventCallback: @escaping SendEventType) {
    isListening = true
    self.sendEventCallback = sendEventCallback
  }

  func session(_ session: WCSession, didReceiveMessage message: [String : Any]) {
    print("Received message from watch:", message)
    if(isListening) {
      self.sendEventCallback?("onChange", message)
    }
  }

  /// Send an event to RN when new data comes in
  func session(_ session: WCSession, didReceiveMessage message: [String : Any], replyHandler: @escaping ([String : Any]) -> Void) {
    if(isListening) {
      self.sendEventCallback?("onChange", message)
    }
  }

  // Disable listening for accelerometer data
  func disableListening() {
    isListening = false;
  }

  func sendToWatch(data: [String: Any], replyHandler: ((Result<[String: Any], Error>) -> Void)? = nil) {
    print("Receiver: sendToWatch called with data:", data)
    
    // Check if the session is active and the watch is reachable
    guard WCSession.default.activationState == .activated else {
      print("Receiver: WCSession is not activated")
      replyHandler?(.failure(NSError(domain: "WatchModule", code: 1, userInfo: [NSLocalizedDescriptionKey: "WCSession is not activated"])))
      return
    }

    print("Receiver: isReachable =", WCSession.default.isReachable)
    
    if WCSession.default.isReachable {
      // Send message with reply handler
      print("Receiver: Sending message to watch (reachable)")
      if let handler = replyHandler {
        WCSession.default.sendMessage(data, replyHandler: { response in
          print("Receiver: Got reply from watch:", response)
          handler(.success(response))
        }, errorHandler: { error in
          print("Receiver: Error sending message to watch:", error.localizedDescription)
          handler(.failure(error))
        })
      } else {
        // Send message without reply handler
        WCSession.default.sendMessage(data, replyHandler: nil, errorHandler: { error in
          print("Receiver: Error sending message to watch: \(error.localizedDescription)")
        })
      }
    } else {
      // Watch is not reachable, try using application context for background updates
      print("Receiver: Watch not reachable, using application context")
      do {
        try WCSession.default.updateApplicationContext(data)
        print("Receiver: Application context updated successfully")
        replyHandler?(.success([:]))
      } catch {
        print("Receiver: Error updating application context:", error.localizedDescription)
        replyHandler?(.failure(error))
      }
    }
  }

  // Junk drawer of methods required for the app to compile
  func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {}
  func sessionDidBecomeInactive(_ session: WCSession) {}
  func sessionDidDeactivate(_ session: WCSession) {}
}
