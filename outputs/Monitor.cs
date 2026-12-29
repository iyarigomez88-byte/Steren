using System;
using System.Threading;
using Windows.Devices.Bluetooth;
using Windows.Devices.Bluetooth.GenericAttributeProfile;

partial class Radio {
    static readonly ManualResetEvent stop = new ManualResetEvent(false);
    static int seconds, frames, bytes;
    static bool subscribed;
    static long remainingMs;

    static void OnFrame(GattCharacteristic source, GattValueChangedEventArgs ev) {
        int size = (int)ev.CharacteristicValue.Length;
        int index = Interlocked.Increment(ref frames);
        Interlocked.Add(ref bytes, size);
        Console.WriteLine("{0:HH:mm:ss.fff}  RX #{1}  {2} bytes", DateTime.Now, index, size);
    }

    static void Listen(GattCharacteristic ch, BluetoothLEDevice dev) {
        if (seconds == 0 || stop.WaitOne(0)) return;
        ch.ValueChanged += OnFrame;
        bool active = false;
        try {
            var status = Wait(ch.WriteClientCharacteristicConfigurationDescriptorAsync(
                GattClientCharacteristicConfigurationDescriptorValue.Notify));
            Console.WriteLine("Suscripcion BLE: "+status);
            if (status != GattCommunicationStatus.Success) {
                Environment.ExitCode = 3;
                return;
            }
            subscribed = active = true;
            if(remainingMs==0) remainingMs=seconds*1000L;
            Console.WriteLine("Escucha restante: {0} ms. Ctrl+C para terminar.",remainingMs);
            var clock = System.Diagnostics.Stopwatch.StartNew();
            while (clock.ElapsedMilliseconds < remainingMs && !stop.WaitOne(250)) {
                if (dev.ConnectionStatus == BluetoothConnectionStatus.Disconnected) {
                    Console.WriteLine("Enlace interrumpido.");
                    subscribed=false;
                    remainingMs=Math.Max(1,remainingMs-clock.ElapsedMilliseconds);
                    Environment.ExitCode = 4;
                    break;
                }
            }
        } finally {
            ch.ValueChanged -= OnFrame;
            if (active && dev.ConnectionStatus == BluetoothConnectionStatus.Connected) {
                var result = Wait(ch.WriteClientCharacteristicConfigurationDescriptorAsync(
                    GattClientCharacteristicConfigurationDescriptorValue.None));
                Console.WriteLine("Cancelar suscripcion: "+result);
                if (result != GattCommunicationStatus.Success) Environment.ExitCode = 5;
            }
            Console.WriteLine("Total: {0} notificaciones, {1} bytes.", frames, bytes);
        }
    }
}

