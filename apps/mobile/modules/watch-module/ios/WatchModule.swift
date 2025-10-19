import ExpoModulesCore

public class WatchModule: Module {
  let receiver = Receiver()
  public func definition() -> ModuleDefinition {
    Name("WatchModule")

    Events("onChange")

    Function("startListening") {
      receiver.registerSendEventCallback(sendEventCallback: self.sendEvent)
    }

    Function("disableListening") {
      receiver.disableListening()
    }

    AsyncFunction("sendToWatch") { (data: [String: Any], promise: Promise) in
      print("WatchModule: sendToWatch called with data:", data)
      receiver.sendToWatch(data: data) { result in
        switch result {
        case .success(let response):
          print("WatchModule: sendToWatch succeeded with response:", response)
          promise.resolve(response)
        case .failure(let error):
          print("WatchModule: sendToWatch failed with error:", error)
          promise.reject(error)
        }
      }
    }
  }
}
