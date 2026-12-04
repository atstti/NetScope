import SpeedTest from '@cloudflare/speedtest'

const NUM_PACKETS = 100
const bridge = window.netscopeTurn

async function measure() {
  if (!bridge) return
  try {
    const credentials = await bridge.input()
    if (!credentials) {
      bridge.result({ status: 'relay' })
      return
    }
    let problem: 'relay' | 'timeout' | null = null
    const engine = new SpeedTest({
      autoStart: false,
      turnServerUri: credentials.server,
      turnServerUser: credentials.username,
      turnServerPass: credentials.credential,
      logAimApiUrl: null,
      logMeasurementApiUrl: null,
      measurements: [{
        type: 'packetLoss', numPackets: NUM_PACKETS, batchSize: 10, batchWaitTime: 25,
        responsesWaitTime: 3000, connectionTimeout: 7000,
      }],
    })
    engine.onError = message => {
      problem = /timeout|timed out/i.test(message) ? 'timeout' : 'relay'
    }
    engine.onFinish = results => {
      const packets = results.getPacketLossDetails()
      if (problem || !packets || 'error' in packets || packets.numMessagesSent !== NUM_PACKETS) {
        bridge.result({ status: problem ?? 'relay' })
        return
      }
      bridge.result({ status: 'complete', sent: packets.numMessagesSent, lost: packets.lostMessages.length })
    }
    engine.play()
  } catch {
    bridge.result({ status: 'relay' })
  }
}

void measure()
