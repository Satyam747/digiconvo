package in.digiconvo.restaurantpos;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.PendingIntent;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.content.Intent;
import android.hardware.usb.UsbConstants;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbDeviceConnection;
import android.hardware.usb.UsbEndpoint;
import android.hardware.usb.UsbInterface;
import android.hardware.usb.UsbManager;
import android.os.Build;
import android.util.Base64;
import android.view.WindowManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.util.HashMap;
import java.util.Set;
import java.util.UUID;

@CapacitorPlugin(
    name = "DigiConvoPrinter",
    permissions = {
        @Permission(
            alias = "bluetooth",
            strings = {
                Manifest.permission.BLUETOOTH_CONNECT,
                Manifest.permission.BLUETOOTH_SCAN
            }
        )
    }
)
public class DigiConvoPrinterPlugin extends Plugin {

    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private static final String ACTION_USB_PERMISSION = "in.digiconvo.restaurantpos.USB_PERMISSION";

    private BluetoothAdapter getBluetoothAdapter() {
        BluetoothManager bm = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        return bm != null ? bm.getAdapter() : BluetoothAdapter.getDefaultAdapter();
    }

    private boolean hasBtPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            return true;
        }
        return getPermissionState("bluetooth") == PermissionState.GRANTED;
    }

    @PluginMethod
    public void listBluetoothPrinters(PluginCall call) {
        if (!hasBtPermission()) {
            requestPermissionForAlias("bluetooth", call, "btListPermsCallback");
            return;
        }
        resolvePairedBluetooth(call);
    }

    @PermissionCallback
    private void btListPermsCallback(PluginCall call) {
        if (hasBtPermission()) {
            resolvePairedBluetooth(call);
        } else {
            call.reject("Bluetooth permission is required to list paired printers.");
        }
    }

    @SuppressLint("MissingPermission")
    private void resolvePairedBluetooth(PluginCall call) {
        try {
            BluetoothAdapter adapter = getBluetoothAdapter();
            if (adapter == null) {
                call.reject("Bluetooth is not supported on this device.");
                return;
            }
            if (!adapter.isEnabled()) {
                call.reject("Please turn on Bluetooth in Android Settings.");
                return;
            }
            Set<BluetoothDevice> bonded = adapter.getBondedDevices();
            JSArray devices = new JSArray();
            if (bonded != null) {
                for (BluetoothDevice d : bonded) {
                    JSObject item = new JSObject();
                    item.put("name", d.getName() != null ? d.getName() : "Unknown Printer");
                    item.put("address", d.getAddress());
                    devices.put(item);
                }
            }
            JSObject ret = new JSObject();
            ret.put("devices", devices);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to list Bluetooth devices: " + e.getMessage());
        }
    }

    @PluginMethod
    public void printBluetooth(PluginCall call) {
        if (!hasBtPermission()) {
            requestPermissionForAlias("bluetooth", call, "btPrintPermsCallback");
            return;
        }
        executeBluetoothPrint(call);
    }

    @PermissionCallback
    private void btPrintPermsCallback(PluginCall call) {
        if (hasBtPermission()) {
            executeBluetoothPrint(call);
        } else {
            call.reject("Bluetooth permission denied.");
        }
    }

    @SuppressLint("MissingPermission")
    private void executeBluetoothPrint(PluginCall call) {
        String address = call.getString("address");
        String dataBase64 = call.getString("dataBase64");
        if (address == null || address.isEmpty() || dataBase64 == null || dataBase64.isEmpty()) {
            call.reject("Both 'address' and 'dataBase64' are required.");
            return;
        }

        new Thread(() -> {
            BluetoothSocket socket = null;
            try {
                BluetoothAdapter adapter = getBluetoothAdapter();
                if (adapter == null || !adapter.isEnabled()) {
                    call.reject("Bluetooth is off or unavailable.");
                    return;
                }
                adapter.cancelDiscovery();
                BluetoothDevice device = adapter.getRemoteDevice(address);
                socket = device.createRfcommSocketToServiceRecord(SPP_UUID);
                socket.connect();

                byte[] payload = Base64.decode(dataBase64, Base64.DEFAULT);
                OutputStream os = socket.getOutputStream();
                int chunkSize = 512;
                for (int offset = 0; offset < payload.length; offset += chunkSize) {
                    int len = Math.min(chunkSize, payload.length - offset);
                    os.write(payload, offset, len);
                    os.flush();
                    Thread.sleep(15);
                }
                Thread.sleep(150);
                os.close();
                socket.close();

                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            } catch (Exception e) {
                try { if (socket != null) socket.close(); } catch (Exception ignored) {}
                call.reject("Bluetooth print failed: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void printLan(PluginCall call) {
        String host = call.getString("host");
        int port = call.getInt("port", 9100);
        String dataBase64 = call.getString("dataBase64");
        if (host == null || host.isEmpty() || dataBase64 == null || dataBase64.isEmpty()) {
            call.reject("Both 'host' (printer IP) and 'dataBase64' are required.");
            return;
        }

        new Thread(() -> {
            Socket socket = null;
            try {
                byte[] payload = Base64.decode(dataBase64, Base64.DEFAULT);
                socket = new Socket();
                socket.connect(new InetSocketAddress(host.trim(), port), 4000);
                OutputStream os = socket.getOutputStream();
                os.write(payload);
                os.flush();
                Thread.sleep(100);
                os.close();
                socket.close();

                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            } catch (Exception e) {
                try { if (socket != null) socket.close(); } catch (Exception ignored) {}
                call.reject("LAN print failed (" + host + ":" + port + "): " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void printUsb(PluginCall call) {
        String dataBase64 = call.getString("dataBase64");
        if (dataBase64 == null || dataBase64.isEmpty()) {
            call.reject("'dataBase64' is required.");
            return;
        }

        new Thread(() -> {
            UsbDeviceConnection conn = null;
            UsbInterface claimedInterface = null;
            try {
                UsbManager usbManager = (UsbManager) getContext().getSystemService(Context.USB_SERVICE);
                if (usbManager == null) {
                    call.reject("USB service unavailable.");
                    return;
                }
                HashMap<String, UsbDevice> deviceList = usbManager.getDeviceList();
                UsbDevice targetDevice = null;
                UsbInterface targetInterface = null;
                UsbEndpoint targetEndpoint = null;

                for (UsbDevice device : deviceList.values()) {
                    for (int i = 0; i < device.getInterfaceCount(); i++) {
                        UsbInterface intf = device.getInterface(i);
                        boolean isPrinter = intf.getInterfaceClass() == UsbConstants.USB_CLASS_PRINTER;
                        for (int j = 0; j < intf.getEndpointCount(); j++) {
                            UsbEndpoint ep = intf.getEndpoint(j);
                            if (ep.getType() == UsbConstants.USB_ENDPOINT_XFER_BULK &&
                                ep.getDirection() == UsbConstants.USB_DIR_OUT) {
                                if (isPrinter || targetDevice == null) {
                                    targetDevice = device;
                                    targetInterface = intf;
                                    targetEndpoint = ep;
                                    if (isPrinter) break;
                                }
                            }
                        }
                        if (targetDevice != null && targetInterface != null &&
                            targetInterface.getInterfaceClass() == UsbConstants.USB_CLASS_PRINTER) {
                            break;
                        }
                    }
                }

                if (targetDevice == null || targetInterface == null || targetEndpoint == null) {
                    call.reject("No USB thermal printer detected. Check OTG cable and printer power.");
                    return;
                }

                if (!usbManager.hasPermission(targetDevice)) {
                    int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0;
                    PendingIntent pi = PendingIntent.getBroadcast(getContext(), 0, new Intent(ACTION_USB_PERMISSION), flags);
                    usbManager.requestPermission(targetDevice, pi);
                    call.reject("USB permission requested. Tap Allow on the popup and press Print again.");
                    return;
                }

                conn = usbManager.openDevice(targetDevice);
                if (conn == null) {
                    call.reject("Could not open USB printer connection.");
                    return;
                }
                if (!conn.claimInterface(targetInterface, true)) {
                    call.reject("Could not claim USB printer interface.");
                    conn.close();
                    return;
                }
                claimedInterface = targetInterface;

                byte[] payload = Base64.decode(dataBase64, Base64.DEFAULT);
                int chunkSize = 4096;
                for (int offset = 0; offset < payload.length; offset += chunkSize) {
                    int len = Math.min(chunkSize, payload.length - offset);
                    byte[] chunk = new byte[len];
                    System.arraycopy(payload, offset, chunk, 0, len);
                    int written = conn.bulkTransfer(targetEndpoint, chunk, len, 3000);
                    if (written < 0) {
                        throw new Exception("USB bulk transfer failed at offset " + offset);
                    }
                }

                conn.releaseInterface(claimedInterface);
                conn.close();
                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            } catch (Exception e) {
                try {
                    if (conn != null && claimedInterface != null) conn.releaseInterface(claimedInterface);
                    if (conn != null) conn.close();
                } catch (Exception ignored) {}
                call.reject("USB print failed: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void keepScreenAwake(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", true);
        getActivity().runOnUiThread(() -> {
            if (enabled) {
                getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
            JSObject ret = new JSObject();
            ret.put("enabled", enabled);
            call.resolve(ret);
        });
    }
}
