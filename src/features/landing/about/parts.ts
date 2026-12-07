/** Prototype components, used on the About page and the Register side panel. */
// From the concept proposal's hardware design.
export const PARTS = [
  { n: '1', label: 'Slit hopper with vibration levelers', body: 'Feeds the sample and spreads kernels into a single layer.' },
  { n: '2', label: 'Indexed belt conveyor', body: 'A stepper motor moves the belt one frame at a time, so every kernel is imaged once.' },
  { n: '3', label: 'Pi NoIR camera + 850 nm filter', body: 'One camera captures each frame twice — under white light and near-infrared — then the two are aligned.' },
  { n: '4', label: 'Switched white and NIR LEDs', body: 'Lighting alternates per capture so both images see the same kernels in the same place.' },
  { n: '5', label: 'Raspberry Pi 5 with touchscreen', body: 'Runs the model on the device with active cooling; works without internet and syncs results later.' },
  { n: '6', label: 'Light-tight acrylic enclosure', body: 'Blocks room light so every image is taken under the same conditions.' },
]
