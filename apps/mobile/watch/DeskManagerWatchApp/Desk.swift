//
//  Desk.swift
//  DeskManagerWatchApp
//
//  Created by Adam Soták on 01/12/2025.
//

import Foundation

struct Desk: Identifiable, Hashable, Decodable {
  let deviceId: String
  let id: String
  let name: String
  
  init(deviceId: String, id: String, name: String) {
    self.deviceId = deviceId
    self.id = id
    self.name = name
  }
}

struct DesksResponse: Decodable {
  let desks: [Desk]
}

struct DeskPreset: Identifiable, Hashable, Decodable {
  let id: String
  let userId: String
  let deskId: String
  let heightMm: Int
  
  init(id: String, userId: String, deskId: String, heightMm: Int) {
    self.id = id
    self.userId = userId
    self.deskId = deskId
    self.heightMm = heightMm
  }
}

struct DeskPresetsResponse: Decodable {
  let presets: [DeskPreset]
}

struct MoveDeskCommandPayload: Codable {
  let positionMm: Int
  var priority: Int? = nil
}
