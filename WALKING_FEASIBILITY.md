# Walking and steps feasibility

Design only, 21 Dec 2026. The local v17 web preview accepts user-entered Exercise check-ins; it does not count steps or detect walking. No phone or B hardware integration has been tested.

## Native phone options
- Android: the official SensorManager guide requires activity-recognition permission before access. Some devices lack a step counter; check availability. Its example reads steps since the last reboot and ties the listener to a service lifecycle. The guide recommends the mobile Recording API for power-efficient recording: https://developer.android.com/health-and-fitness/fitness/basic-app/read-step-count-data
- iOS: Apple's CMPedometer offers system-generated walking data, including historical and live step counts. The app needs NSMotionUsageDescription and a user-facing access prompt; availability must be checked: https://developer.apple.com/documentation/coremotion/cmpedometer

These are native APIs, not evidence that the current static web app can access a step counter. A native app or bridge and real-device tests would be needed. B SDK/sensor capabilities and online-round rules remain unverified. No API, sensor, permission, install or integration was used for this investigation.

## Possible future scope
Default off. Ask the user before accessing motion data, check availability, and retain manual Exercise check-ins when unavailable or denied. Show the source, time interval and uncertainty; do not present unavailable data as zero. Let the user review before saving locally, stop tracking, and delete their records.
Treat steps as limited activity data, not a complete measure of exercise. Do not infer intensity, calories, health outcomes or distance without validated support. A phone not carried, device differences, resets and background restrictions can affect results.
Before implementation, verify the competition rules and device/SDK constraints. Evaluate consent and revocation, reboot/reset boundaries, duplicate intervals, offline behavior, battery and accessibility. Compare counts with a documented reference across representative devices and conditions; report limitations. Obtain approval before any required software installation. Do not transmit wellness data to a cloud service.

