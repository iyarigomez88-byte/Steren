using System;
using System.Collections.Generic;
using Windows.Devices.Bluetooth.Advertisement;
using System.Threading;
using System.Text.RegularExpressions;
using Windows.Devices.Bluetooth;
using Windows.Devices.Bluetooth.GenericAttributeProfile;
using Windows.Storage.Streams;
partial class Radio {
 static ulong target;
 static string suffix;

 static bool connected;
 static T Wait<T>(Windows.Foundation.IAsyncOperation<T> op){
  var info=(Windows.Foundation.IAsyncInfo)op;
  var timer=System.Diagnostics.Stopwatch.StartNew();
  while(info.Status==Windows.Foundation.AsyncStatus.Started){
   if(timer.ElapsedMilliseconds>=10000){
    info.Cancel();
    throw new TimeoutException("Tiempo agotado en Bluetooth (10 s)");
   }
   Thread.Sleep(50);
  }
  return op.GetResults();
 }
 static void ReadDevice(){
  using(var dev=Wait(BluetoothLEDevice.FromBluetoothAddressAsync(target))){
   if(dev==null){Console.WriteLine("Windows no pudo abrir BLE");return;}
   Console.WriteLine("Estado antes de consultar: "+dev.ConnectionStatus); {
    
    var result=Wait(dev.GetGattServicesAsync(BluetoothCacheMode.Uncached));
    Console.WriteLine("GATT "+result.Status+" servicios="+result.Services.Count);
    if(result.Status!=GattCommunicationStatus.Success)return;

    foreach(var svc in result.Services)using(svc){
     Console.WriteLine("Servicio "+svc.Uuid);      if(svc.Uuid.ToString().StartsWith("0000fd50") || svc.Uuid.ToString().StartsWith("00001800")){
      var list=Wait(svc.GetCharacteristicsAsync(BluetoothCacheMode.Uncached));
      Console.WriteLine("Caracteristicas: "+list.Status);
      if(list.Status!=GattCommunicationStatus.Success)continue;
      GattCharacteristic notify=null; foreach(var ch in list.Characteristics){
       if(ch.Uuid.ToString()=="00000002-0000-1001-8001-00805f9b07d0" && ch.CharacteristicProperties.HasFlag(GattCharacteristicProperties.Notify))notify=ch; Console.WriteLine(ch.Uuid+" "+ch.CharacteristicProperties);
              if(ch.Uuid.ToString()=="00000003-0000-1001-8001-00805f9b07d0"){
        var data=Wait(ch.ReadValueAsync(BluetoothCacheMode.Uncached));
        Console.WriteLine("Lectura Tuya: "+data.Status);
        if(data.Status==GattCommunicationStatus.Success){
         Console.WriteLine("Bytes recibidos: "+data.Value.Length);
         using(var rd=DataReader.FromBuffer(data.Value)){
          byte[] bytes=new byte[rd.UnconsumedBufferLength];rd.ReadBytes(bytes);
          if(System.Text.Encoding.ASCII.GetString(bytes).Contains("CCTV-235"))Console.WriteLine("Modelo CCTV-235 confirmado");
         }
        }
       }
       if(ch.Uuid.ToString().StartsWith("00002a00")){
        var rr=Wait(ch.ReadValueAsync(BluetoothCacheMode.Uncached));
        if(rr.Status==GattCommunicationStatus.Success)using(var rd=DataReader.FromBuffer(rr.Value)){
         Console.WriteLine("Nombre BLE: "+Regex.Replace(rd.ReadString(rd.UnconsumedBufferLength),"[^A-Za-z0-9_ .-]",""));
        }
       }
      }
      if(notify!=null){
       connected=true;
       if(seconds>0) Listen(notify,dev);
      }
     }
     if(!svc.Uuid.ToString().StartsWith("0000180a"))continue;
     foreach(var field in new[]{"2a24","2a29"}){
      var chars=Wait(svc.GetCharacteristicsForUuidAsync(new Guid("0000"+field+"-0000-1000-8000-00805f9b34fb")));
      foreach(var c in chars.Characteristics){
       var r=Wait(c.ReadValueAsync());
       if(r.Status==GattCommunicationStatus.Success)using(var reader=DataReader.FromBuffer(r.Value)){
        Console.WriteLine((field=="2a24"?"Modelo: ":"Fabricante: ")+Regex.Replace(reader.ReadString(reader.UnconsumedBufferLength),"[^A-Za-z0-9_ .-]",""));
       }
      }
     }
    }
   }
  }
 }
 static HashSet<ulong> seen=new HashSet<ulong>();
 static HashSet<string> printed=new HashSet<string>();
 static void Receive(BluetoothLEAdvertisementWatcher w,BluetoothLEAdvertisementReceivedEventArgs e){
  lock(seen){
   seen.Add(e.BluetoothAddress);
   var a=e.Advertisement;
   string name=a.LocalName??"", services="", makers="";
   foreach(var u in a.ServiceUuids)services+=" "+u.ToString().Substring(0,8);
   foreach(var m in a.ManufacturerData)makers+=" "+m.CompanyId.ToString("X4");
   if(!Regex.IsMatch(name,"CCTV|Steren|Tuya|IPC|SmartLife|Camera|TY_",RegexOptions.IgnoreCase))name="";
   if(name=="" && !Regex.IsMatch(services,"a201|fd50|1910") && !makers.Contains("07D0"))return;
   if(target==0 && suffix==(e.BluetoothAddress&65535).ToString("X4") && services.Contains("fd50")){target=e.BluetoothAddress;} string line=String.Format("BLE {0:X4} {1} servicios={2} fabricante={3}",e.BluetoothAddress&65535,Regex.Replace(name,"[^A-Za-z0-9_ .-]",""),services,makers);
   if(printed.Add(line))Console.WriteLine(line+" RSSI="+e.RawSignalStrengthInDBm);
  }
 }
 static void Main(string[] args) {
  suffix=args.Length>0 ? args[0].ToUpperInvariant() : "";
  if(args.Length>2 || (args.Length>0 && !Regex.IsMatch(suffix,"^[A-F0-9]{4}$")) ||
    (args.Length==2 && (!int.TryParse(args[1],out seconds) || seconds<1 || seconds>3600))){
   Console.Error.WriteLine("Uso: Radio.exe [sufijo BLE] [segundos 1-3600]");
   Environment.ExitCode=2;
   return;
  }
  Console.CancelKeyPress += delegate(object sender, ConsoleCancelEventArgs e){ e.Cancel=true; stop.Set(); };
  var w=new BluetoothLEAdvertisementWatcher();
  try {
   w.ScanningMode=BluetoothLEScanningMode.Active;
   w.Received+=Receive;
   w.Start();
   Console.WriteLine("Buscando anuncios Bluetooth LE...");
   for(int i=0;i<120 && !stop.WaitOne(100);i++){
    lock(seen) if(target!=0)break;
   }
   if(stop.WaitOne(0))return;
   if(w.Status==BluetoothLEAdvertisementWatcherStatus.Aborted)throw new InvalidOperationException("Bluetooth LE no disponible");
   if(target!=0){
    for(int attempt=1;attempt<=3;attempt++){
     if(attempt>1 && stop.WaitOne(1200*attempt)) break;
     connected=false;
     subscribed=false;
     Environment.ExitCode=0;
     Console.WriteLine("Conexion {0}/3",attempt);
     try { ReadDevice(); }
     catch(Exception error){ if(subscribed || attempt==3) throw; Console.Error.WriteLine(error.Message); }
     if(stop.WaitOne(0) || (seconds==0 ? connected : subscribed) || Environment.ExitCode==5)break;
    }
    if(Environment.ExitCode==0 && (!connected || (seconds>0 && !subscribed)))Environment.ExitCode=3;
   } else if(suffix!=""){
    Console.WriteLine("No se recibio un anuncio FD50 de "+suffix+" en 12 s.");
    Environment.ExitCode=1;
   }
  }catch(Exception ex){
   Console.Error.WriteLine(ex.Message);
   Environment.ExitCode=4;
  }finally{
   if(stop.WaitOne(0))Environment.ExitCode=130;
   w.Received-=Receive;
   w.Stop();
   lock(seen)Console.WriteLine("Emisores BLE observados: "+seen.Count);
  }
 }
}


