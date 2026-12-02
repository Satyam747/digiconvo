package in.digiconvo.restaurantpos;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(DigiConvoPrinterPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
