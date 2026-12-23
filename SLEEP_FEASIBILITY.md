# Sleep stages and guidance: feasibility (21 Dec 2026)

Design only. The phone is the current stand-in for B glasses. The local static prototype does not measure or import Core, REM or deep sleep. Its optional sleep ideas are general, not derived from a person's data. No health permissions or data have been accessed.

## Possible sources, not implemented
- Apple HealthKit has sleepAnalysis category samples, including asleepCore, asleepREM, asleepDeep and asleepUnspecified. A native iOS app could request read access to samples already written by a source; the API does not itself establish their source, completeness or accuracy. See https://developer.apple.com/documentation/healthkit/hkcategoryvaluesleepanalysis
- Android Health Connect exposes SleepSessionRecord and stage records, with availability and protected sleep permissions. A native Android integration could read records only if a compatible source has supplied them and the user grants access. See https://developer.android.com/health-and-fitness/health-connect/features/sleep-sessions
- Apple's Estimating Sleep Stages from Apple Watch describes a classifier using a worn watch, not a phone alone. Wearable stages are estimates; polysomnography uses several physiological signals and expert scoring. Do not present a phone-only web demo as stage sensing or a wearable estimate as diagnosis.

## Proposed interaction
1. Default to unknown. Explain the source and request an explicit, optional native permission only if a compatible integration is built. Denied, unavailable, missing, partial and unspecified records remain unknown; never invent stages or treat missing as zero.
2. Let the user select a period and review source, timestamp, labels and coverage before any local summary. Preserve source labels; do not silently equate Android light with Apple Core. Handle overlapping sessions, time zones and duplicate sources explicitly.
3. Label imported stages as source estimates, not verified sleep or medical findings. Offer a manual note independently. Keep health data local by default, minimize retention, provide deletion, and do not send it to a model or service without specific authorization.
4. Continue optional general sleep-habit ideas with their source. Do not claim a stage-specific deficit, diagnosis or treatment, or promise to increase a stage from one night's estimate. Any data-dependent suggestion needs evidence, clinician review, a clear scope and testing before implementation.

NHLBI's general Healthy Sleep Habits describes regular scheduling and quiet pre-bed time: https://www.nhlbi.nih.gov/health/sleep-deprivation/healthy-sleep-habits

## Validation gates
Verify platform requirements, permission revocation, no-data and privacy behavior, source provenance, time-zone and overlap handling, and accessibility on real devices with fictional or consented test data. Evaluate any stage interpretation against appropriate reference data and obtain clinical review. This document is not an implementation or validation result.

