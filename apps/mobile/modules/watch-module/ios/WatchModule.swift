import ExpoModulesCore

public class WatchModule: Module {
  let receiver = Receiver()

  public func definition() -> ModuleDefinition {
    Name("WatchModule")

    Function("sendToWatch") { (data: [String: Any]) in
      try self.receiver.sendToWatch(data: data)
    }
  }
}
