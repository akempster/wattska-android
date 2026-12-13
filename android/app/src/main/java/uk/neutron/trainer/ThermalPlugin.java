package uk.neutron.trainer;

import android.content.Context;
import android.os.Build;
import android.os.PowerManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * The phone's thermal state, so the web client can log it next to the 3D frame rate.
 * Reached as Capacitor.Plugins.Thermal. No permissions needed.
 */
@CapacitorPlugin(name = "Thermal")
public class ThermalPlugin extends Plugin {

    /** How far ahead getThermalHeadroom forecasts, in seconds. */
    private static final int HEADROOM_FORECAST_S = 10;

    /**
     * { status: 0–6 (PowerManager.THERMAL_STATUS_NONE…SHUTDOWN), or -1 below API 29;
     *   headroom?: getThermalHeadroom(10), API 30+, left out when NaN }.
     */
    @PluginMethod
    public void status(PluginCall call) {
        JSObject ret = new JSObject();
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        if (pm == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            ret.put("status", -1);
            call.resolve(ret);
            return;
        }
        ret.put("status", pm.getCurrentThermalStatus());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            float headroom = pm.getThermalHeadroom(HEADROOM_FORECAST_S);
            if (!Float.isNaN(headroom)) ret.put("headroom", (double) headroom);
        }
        call.resolve(ret);
    }
}
