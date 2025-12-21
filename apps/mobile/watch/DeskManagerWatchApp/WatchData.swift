//
//  WatchData.swift
//  DeskManagerWatchApp
//
//  Created by Adam Soták on 01/12/2025.
//

import Foundation

// Ideally would use Keychain access groups for secure data
// but this is an academic project and I didn't setup entitlements
class WatchDataManager {
  static let shared = WatchDataManager()
  
  private let suiteName = "group.com.deskmanger.app"
  private let defaults: UserDefaults?
  
  private struct Keys {
    static let sessionToken = "sessionToken"
  }
  
  private init() {
    self.defaults = UserDefaults(suiteName: suiteName)
  }
  
  func isLoggedIn() -> Bool {
    return self.getSessionToken().isEmpty == false
  }
  
  func getSessionToken() -> String {
    return defaults?.string(forKey: Keys.sessionToken) ?? ""
  }
  
  func storeSessionToken(_ token: String?) {
    defaults?.setValue(token, forKey: Keys.sessionToken)
  }
  
  private func makeGetRequest(url: String) async -> Data? {
    let sessionToken = self.getSessionToken()
    let backendUrl = Bundle.main.infoDictionary?["BACKEND_URL"] as? String ?? ""
    
    if sessionToken.isEmpty {
      print("Missing sessionToken")
      return nil
    }
    
    if backendUrl.isEmpty {
      print("Missing BACKEND_URL variable")
      return nil
    }
    
    var request = URLRequest(url: URL(string: "\(backendUrl)\(url)")!)
    request.addValue("; better-auth.session_token=\(sessionToken)", forHTTPHeaderField: "Cookie")
    request.httpMethod = "GET"
    
    do {
      let (data, response) = try await URLSession.shared.data(for: request)
      
      guard let httpResponse = response as? HTTPURLResponse,
            (200...299).contains(httpResponse.statusCode) else {
        throw URLError(.badServerResponse)
      }
      
      return data
    } catch {
      print("Error performing request: \(error)")
      return nil
    }
  }
  
  private func makePostRequest<Payload: Encodable>(url: String, payload: Payload) async -> Data? {
    let sessionToken = self.getSessionToken()
    let backendUrl = Bundle.main.infoDictionary?["BACKEND_URL"] as? String ?? ""
    
    if sessionToken.isEmpty {
      print("Missing sessionToken")
      return nil
    }
    
    if backendUrl.isEmpty {
      print("Missing BACKEND_URL variable")
      return nil
    }
    
    var request = URLRequest(url: URL(string: "\(backendUrl)\(url)")!)
    request.addValue("; better-auth.session_token=\(sessionToken)", forHTTPHeaderField: "Cookie")
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.httpMethod = "POST"
    
    do {
      request.httpBody = try JSONEncoder().encode(payload)
      
      let (data, response) = try await URLSession.shared.data(for: request)
      
      guard let httpResponse = response as? HTTPURLResponse,
            (200...299).contains(httpResponse.statusCode) else {
        throw URLError(.badServerResponse)
      }
      
      return data
    } catch {
      print("Error performing request: \(error)")
      return nil
    }
  }
  
  func fetchDesks() async -> [Desk] {
    do {
      guard let data = await makeGetRequest(url: "/api/me/desks") else {
        print("makeRequest returned nil data for /api/me/desks")
        return []
      }
      
      let decoder = JSONDecoder()
      let payload = try decoder.decode(DesksResponse.self, from: data)
      
      return payload.desks
    } catch {
      print("Error fetching desks: \(error)")
      return []
    }
  }
  
  func fetchDeskHeightById(_ deskId: String) async -> Int {
    do {
      guard let data = await makeGetRequest(url: "/api/desks/\(deskId)") else {
        print("makeRequest returned nil data for /api/desks/\(deskId)")
        return Constants.MIN_HEIGHT_DEFAULT
      }
      
      let json = try JSONSerialization.jsonObject(with: data) as? [String: Any]
      let positionMm: Int? = (json?["reported"] as? [String: Any])?["positionMm"] as? Int
      
      return positionMm ?? Constants.MIN_HEIGHT_DEFAULT
    } catch {
      print("Error fetching desks: \(error)")
      return Constants.MIN_HEIGHT_DEFAULT
    }
  }
  
  func fetchDeskPresetsById(_ deskId: String) async -> [DeskPreset] {
    do {
      guard let data = await makeGetRequest(url: "/api/desks/\(deskId)/presets") else {
        print("makeRequest returned nil data for /api/desks/\(deskId)/presets")
        return []
      }
      
      let decoder = JSONDecoder()
      let payload = try decoder.decode(DeskPresetsResponse.self, from: data)
      
      return payload.presets
    } catch {
      print("Error fetching desks: \(error)")
      return []
    }
  }
  
  func sendMoveCommand(deskId: String, height: Int) async -> Bool {
    let moveCommand = MoveDeskCommandPayload(positionMm: height)
    guard let data = await makePostRequest(url: "/api/desks/\(deskId)/move", payload: moveCommand) else {
      print("makeRequest returned nil data for /api/desks/\(deskId)/move")
      return false
    }
    
    return true
  }
}
