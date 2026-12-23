CREATE TABLE IF NOT EXISTS registration_cities (
 id text PRIMARY KEY, name text NOT NULL, state text NOT NULL,
 latitude numeric(9,6) NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude numeric(9,6) NOT NULL CHECK(longitude BETWEEN -180 AND 180)
);
INSERT INTO registration_cities(id,name,state,latitude,longitude) VALUES
('delhi','New Delhi','Delhi',28.613900,77.209000),('gurugram','Gurugram','Haryana',28.459500,77.026600),
('noida','Noida','Uttar Pradesh',28.535500,77.391000),('mumbai','Mumbai','Maharashtra',19.076000,72.877700),
('pune','Pune','Maharashtra',18.520400,73.856700),('bengaluru','Bengaluru','Karnataka',12.971600,77.594600),
('hyderabad','Hyderabad','Telangana',17.385000,78.486700),('chennai','Chennai','Tamil Nadu',13.082700,80.270700),
('kolkata','Kolkata','West Bengal',22.572600,88.363900),('ahmedabad','Ahmedabad','Gujarat',23.022500,72.571400),
('jaipur','Jaipur','Rajasthan',26.912400,75.787300),('lucknow','Lucknow','Uttar Pradesh',26.846700,80.946200),
('chandigarh','Chandigarh','Chandigarh',30.733300,76.779400),('kochi','Kochi','Kerala',9.931200,76.267300),
('bhopal','Bhopal','Madhya Pradesh',23.259900,77.412600),('indore','Indore','Madhya Pradesh',22.719600,75.857700),
('bhubaneswar','Bhubaneswar','Odisha',20.296100,85.824500),('guwahati','Guwahati','Assam',26.144500,91.736200),
('patna','Patna','Bihar',25.594100,85.137600),('visakhapatnam','Visakhapatnam','Andhra Pradesh',17.686800,83.218500)
ON CONFLICT (id) DO NOTHING;
ALTER TABLE partners ADD COLUMN IF NOT EXISTS registration_city_id text REFERENCES registration_cities(id);
ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS registration_city_id text REFERENCES registration_cities(id);
CREATE INDEX IF NOT EXISTS partners_registration_city_idx ON partners(registration_city_id,created_at);
CREATE INDEX IF NOT EXISTS customer_registration_city_idx ON customer_profiles(registration_city_id,created_at);
