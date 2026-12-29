package com.dipak.authapp.dairy;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

import java.io.IOException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class TwilioMessagingTest {
    @Test
    void bothChannelsUseEncodedIndianRecipientAndHandleProviderOutcomes() {
        var builder = RestClient.builder().baseUrl("https://provider.invalid");
        var mock = MockRestServiceServer.bindTo(builder).build();
        var client = builder.build();
        String url = "https://provider.invalid/2010-04-01/Accounts/test/Messages.json";
        mock.expect(requestTo(url)).andExpect(method(HttpMethod.POST))
                .andExpect(content().string("From=%2B10000000000&To=%2B910123456789&Body=Milk+%26+tea"))
                .andRespond(withSuccess("{\"sid\":\"SM123\",\"status\":\"queued\",\"extra\":123}", MediaType.APPLICATION_JSON));
        mock.expect(requestTo(url))
                .andExpect(content().string("From=whatsapp%3A%2B10000000000&To=whatsapp%3A%2B910123456789&Body=Hi"))
                .andRespond(withBadRequest());
        mock.expect(requestTo(url)).andRespond(withException(new IOException("Disconnected")));
        assertEquals(new TwilioMessaging.Result("Accepted", "SM123"),
                TwilioMessaging.submit(client, "test", "SMS", "+10000000000", "0123456789", "Milk & tea"));
        assertEquals("Rejected", TwilioMessaging.submit(client, "test", "WhatsApp", "+10000000000", "0123456789", "Hi").outcome());
        assertEquals("Unknown", TwilioMessaging.submit(client, "test", "SMS", "+10000000000", "0123456789", "Hi").outcome());
        mock.verify();
    }

    @Test
    void requiresOwnerConfigurationAndDisablesLiveTrafficInDemo() {
        var env = new MockEnvironment()
                .withProperty("DAIRY_TWILIO_ACCOUNT_SID", "AC" + "a".repeat(32))
                .withProperty("DAIRY_TWILIO_API_KEY", "SK" + "b".repeat(32))
                .withProperty("DAIRY_TWILIO_API_SECRET", "synthetic")
                .withProperty("DAIRY_TWILIO_SMS_FROM", "+10000000000");
        assertFalse(new TwilioMessaging(env).available("SMS"));
        env.setProperty("DAIRY_TWILIO_ENABLED", "true");
        assertTrue(new TwilioMessaging(env).available("SMS"));
        env.setActiveProfiles("demo");
        assertFalse(new TwilioMessaging(env).available("SMS"));
    }
}
